import type {DataRouter, RouteObject} from "react-router";

type PatchFn = (routeId: string | null, children: RouteObject[]) => void;

import {AccessPolicyToken} from "@zovuh/react-core/access";
import type {ServiceContainer} from "@zovuh/react-core/di";
import type {BootTiming} from "@zovuh/react-core/diagnostics";
import {AppError} from "@zovuh/react-core/error";
import type {Localization, TranslationRegistry} from "@zovuh/react-core/i18n";
import {
  type LazyModuleDefinition,
  type ModuleDefinition,
  validateModuleContract,
} from "@zovuh/react-core/module";
import type {NavigationRegistry} from "@zovuh/react-core/navigation";
import {
  buildPatchForRoutes,
  normalizePath,
  pathUnderPrefix,
  type RouteObjectOptions,
  type RouteRegistry,
} from "@zovuh/react-core/routing";
import {silentTelemetry, type Telemetry, TelemetryToken} from "@zovuh/react-core/telemetry";

import {declaresAccess} from "./declaresAccess.js";

export type ModuleRuntimeOptions = {
  readonly container: ServiceContainer;
  readonly routes: RouteRegistry;
  readonly navigation: NavigationRegistry;
  readonly translations: TranslationRegistry;
  readonly localization: Localization;
  readonly routeOptions: RouteObjectOptions;
  readonly defaultLocale: string;
  readonly debug: boolean;
  readonly bootTimeoutMs?: number;
  readonly strictAccessAlignment: boolean;
};

/**
 * Loads lazy modules once, registers their contributions, boots them and patches the
 * router. Shared by `app.loadModule` and `patchRoutesOnNavigation`.
 */
export class ModuleRuntime {
  private readonly options: ModuleRuntimeOptions;
  private readonly pending = new Map<string, LazyModuleDefinition>();
  private readonly loading = new Map<string, Promise<void>>();
  private readonly loaded = new Set<string>();
  private readonly knownLayouts = new Set<string>();
  /** Eager + lazy modules that have been booted, in boot order (dispose reverses this). */
  readonly booted: ModuleDefinition[] = [];
  private router: DataRouter | undefined;
  private readonly timings: BootTiming[];

  constructor(options: ModuleRuntimeOptions, timings: BootTiming[]) {
    this.options = options;
    this.timings = timings;
  }

  private applyRoutes(
    built: ReturnType<typeof buildPatchForRoutes>,
    patch?: PatchFn,
  ): void {
    const apply: PatchFn =
      patch ??
      ((routeId, children) => {
        if (!this.router) {
          throw new AppError("router_missing", "Cannot patch routes before the router exists.");
        }
        this.router.patchRoutes(routeId, children);
      });

    if (built.root.length > 0) {
      apply(null, built.root);
    }
    for (const {layoutKey, children} of built.intoLayout) {
      apply(`layout:${layoutKey}`, children);
    }
  }

  attachRouter(router: DataRouter): void {
    this.router = router;
  }

  rememberLayoutKeys(keys: Iterable<string>): void {
    for (const key of keys) {
      this.knownLayouts.add(key);
    }
  }

  registerPending(modules: readonly LazyModuleDefinition[]): void {
    for (const module of modules) {
      this.pending.set(module.id, module);
    }
  }

  isLoaded(id: string): boolean {
    return this.loaded.has(id);
  }

  findByPath(pathname: string): LazyModuleDefinition | undefined {
    const path = normalizePath(pathname);
    for (const module of this.pending.values()) {
      if (this.loaded.has(module.id)) {
        continue;
      }
      if (module.routePrefixes.some((prefix) => pathUnderPrefix(path, prefix))) {
        return module;
      }
    }
    return undefined;
  }

  /** `patch` from `patchRoutesOnNavigation` rematches the in-flight navigation; prefer it when present. */
  async loadModule(id: string, patch?: PatchFn): Promise<void> {
    if (this.loaded.has(id)) {
      return;
    }
    const existing = this.loading.get(id);
    if (existing) {
      await existing;
      return;
    }

    const descriptor = this.pending.get(id);
    if (!descriptor) {
      throw new AppError("module_not_lazy", `Module "${id}" is not a pending lazy module.`);
    }

    const run = this.loadOne(descriptor, patch);
    this.loading.set(id, run);
    try {
      await run;
    } finally {
      this.loading.delete(id);
    }
  }

  async discover(pathname: string, patch?: PatchFn): Promise<boolean> {
    const match = this.findByPath(pathname);
    if (!match) {
      return false;
    }
    await this.loadModule(match.id, patch);
    return true;
  }

  private async loadOne(descriptor: LazyModuleDefinition, patch?: PatchFn): Promise<void> {
    for (const dependency of descriptor.dependsOn ?? []) {
      if (dependency.kind === "lazy-module" && !this.loaded.has(dependency.id)) {
        await this.loadModule(dependency.id, patch);
      }
    }

    const started = performance.now();
    const module = await descriptor.load();
    if (module.id !== descriptor.id) {
      throw new AppError(
        "module_id_mismatch",
        `Lazy module "${descriptor.id}" loaded a definition with id "${module.id}".`,
      );
    }
    if (module.kind !== "module") {
      throw new AppError("module_lazy_body_invalid", `Lazy module "${descriptor.id}" must load an eager ModuleDefinition.`);
    }

    assertRoutesUnderPrefixes(module, descriptor.routePrefixes);

    const {container, routes, navigation, translations, localization, routeOptions, defaultLocale, debug, bootTimeoutMs} =
      this.options;

    container.runRegistration((services) => {
      module.services?.(services);
    });

    module.routes?.forEach((route) => routes.add(route, module.id));
    module.navigation?.forEach((item) => navigation.addUnlessOwned(item, module.id));
    if (module.translations) {
      translations.add(module.id, module.translations, {eager: !module.lazyTranslations});
    }

    validateModuleContract([module], {
      defaultLocale: defaultLocale as never,
      strictAccessAlignment: this.options.strictAccessAlignment,
    });

    if (declaresAccess(module) && !container.has(AccessPolicyToken)) {
      throw new AppError(
        "access_policy_missing",
        `Module "${module.id}" declares \`access\`, but no AccessPolicy is registered.`,
      );
    }

    if (module.translations && !module.lazyTranslations) {
      await localization.ensureNamespaces([module.id]);
    }

    await bootModule(module, {services: container}, bootTimeoutMs);

    // Layouts already in the router (eager) receive children; brand-new layouts are patched at root.
    const built = buildPatchForRoutes(module.routes ?? [], routeOptions, this.knownLayouts);
    this.applyRoutes(built, patch);
    for (const route of module.routes ?? []) {
      if (route.layout) {
        this.knownLayouts.add(route.layout.key);
      }
    }

    this.loaded.add(module.id);
    this.booted.push(module);
    this.pending.delete(descriptor.id);

    const ms = Number((performance.now() - started).toFixed(2));
    if (debug) {
      this.timings.push({phase: "load", owner: module.id, ms});
    }
    telemetryOf(container).track({type: "module_load", id: module.id, ms});
  }
}

function assertRoutesUnderPrefixes(module: ModuleDefinition, prefixes: readonly string[]): void {
  const normalized = prefixes.map(normalizePath);
  for (const route of module.routes ?? []) {
    const path = normalizePath(route.path);
    if (!normalized.some((prefix) => pathUnderPrefix(path, prefix))) {
      throw new AppError(
        "module_prefix_mismatch",
        `Module "${module.id}" registers route "${path}" outside its lazy routePrefixes (${normalized.join(", ")}).`,
      );
    }
  }
}

async function bootModule(
  module: ModuleDefinition,
  context: {services: ServiceContainer},
  timeoutMs: number | undefined,
): Promise<void> {
  if (!module.boot) {
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const running = Promise.resolve().then(() => module.boot?.(context));
    if (timeoutMs === undefined) {
      await running;
      return;
    }
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new AppError("module_boot_timeout", `"${module.id}" did not finish booting in ${timeoutMs}ms.`)),
        timeoutMs,
      );
    });
    running.catch(() => undefined);
    await Promise.race([running, timeout]);
  } catch (cause) {
    if (cause instanceof AppError && cause.code === "module_boot_timeout") {
      throw cause;
    }
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new AppError("module_boot_failed", `"${module.id}" failed to boot: ${detail}`, {cause});
  } finally {
    clearTimeout(timer);
  }
}

function telemetryOf(container: ServiceContainer): Telemetry {
  return container.has(TelemetryToken) ? container.resolve(TelemetryToken) : silentTelemetry;
}
