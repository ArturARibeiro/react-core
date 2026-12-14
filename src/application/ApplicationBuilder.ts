import type {ComponentType, ReactNode} from "react";
import {
  createBrowserRouter,
  data,
  type DataRouter,
  type MiddlewareFunction,
  type PatchRoutesOnNavigationFunction,
  redirect,
  type RouteObject,
} from "react-router";

import {AccessPolicyToken, type AccessRequirement} from "@zovuh/react-core/access";
import {ServiceContainer, type ServiceResolver} from "@zovuh/react-core/di";
import type {ApplicationSnapshot, BootTiming} from "@zovuh/react-core/diagnostics";
import {AppError} from "@zovuh/react-core/error";
import {type I18nConfig, Localization, LocalizationToken, TranslationRegistry} from "@zovuh/react-core/i18n";
import {
  type AnyModuleDefinition,
  type BootHook,
  type LazyModuleDefinition,
  type ModuleDefinition,
  groupByDependencyLevel,
  isEagerModule,
  isLazyModule,
  type PlatformDefinition,
  resolveModuleGraph,
  validateModuleContract,
} from "@zovuh/react-core/module";
import {NavigationRegistry, NavigationToken} from "@zovuh/react-core/navigation";
import {
  buildRouteObjects,
  normalizePath,
  notFoundRouteObject,
  prefixesOverlap,
  type RouteDefinition,
  RoutePrefetcherToken,
  RouteRegistry,
} from "@zovuh/react-core/routing";
import {silentTelemetry, TelemetryToken} from "@zovuh/react-core/telemetry";
import {createRouteErrorBoundary, HydrateFallback, type ResolveHome} from "@zovuh/react-core/ui";

import {Application} from "./Application.js";
import {declaresAccess} from "./declaresAccess.js";
import {ModuleRuntime} from "./ModuleRuntime.js";

export type CreateRouterOptions = {
  readonly patchRoutesOnNavigation?: PatchRoutesOnNavigationFunction;
};

export type ApplicationOptions = {
  readonly i18n: I18nConfig;
  /** Router factory. Defaults to `createBrowserRouter`; tests pass `createMemoryRouter`. */
  readonly createRouter?: (routes: RouteObject[], options?: CreateRouterOptions) => DataRouter;
  /** Wraps the router tree (e.g. React Query's `QueryClientProvider`). */
  readonly providers?: (children: ReactNode) => ReactNode;
  readonly HydrateFallback?: ComponentType;
  readonly ErrorBoundary?: ComponentType;
  /** Home path for the default route error screen. Defaults to `"/"`. */
  readonly resolveHome?: ResolveHome;
  /** Collects boot timings and treats nav/route access mismatches as errors. */
  readonly debug?: boolean;
  /**
   * How module `boot` hooks run. `"parallel"` (default) starts the modules of one dependency
   * level together and moves on when all finished; a module always boots after what it
   * `dependsOn`. `"sequential"` boots one module at a time, in dependency order.
   */
  readonly bootMode?: "parallel" | "sequential";
  /**
   * Fails the build with `platform_boot_timeout` / `module_boot_timeout` when a `boot` hook
   * does not settle in time. The hook itself is not cancelled; its result is ignored.
   */
  readonly bootTimeoutMs?: number;
  readonly onMount?: (app: Application) => void | Promise<void>;
  readonly onDispose?: (app: Application) => void | Promise<void>;
};

/** i18n namespace of the core's own UI (error screens…). */
const CORE_NAMESPACE = "core";

/**
 * Collects the platform and the modules, then builds the application in fixed phases:
 *
 * 1. resolve the module graph (dependency order, duplicates, cycles);
 * 2. register platform services, then drop modules whose gate is off;
 * 3. register eager modules; keep enabled lazy descriptors for later;
 * 4. collect routes, navigation and translations (validated as they arrive);
 * 5. validate module contract, check AccessPolicy, load locale, seal the container;
 * 6. boot the platform, then each enabled eager module;
 * 7. create the router (with fog-of-war when lazy modules remain).
 */
export class ApplicationBuilder {
  private readonly options: ApplicationOptions;
  private readonly modules: AnyModuleDefinition[] = [];
  private platform: PlatformDefinition | undefined;
  private built = false;

  constructor(options: ApplicationOptions) {
    this.options = options;
  }

  usePlatform(platform: PlatformDefinition): this {
    this.assertNotBuilt();
    if (this.platform) {
      throw new AppError("platform_already_set", `Platform "${this.platform.id}" is already set.`);
    }
    this.platform = platform;
    return this;
  }

  useModules(modules: readonly AnyModuleDefinition[]): this {
    this.assertNotBuilt();
    this.modules.push(...modules);
    return this;
  }

  async build(): Promise<Application> {
    this.assertNotBuilt();
    this.built = true;

    const platform = this.platform;
    if (!platform) {
      throw new AppError("platform_missing", "Call usePlatform() before build().");
    }

    const debug = Boolean(this.options.debug);
    const timings: BootTiming[] = [];
    const ordered = resolveModuleGraph(this.modules);
    const services = new ServiceContainer();
    const routes = new RouteRegistry();
    const navigation = new NavigationRegistry();
    const translations = new TranslationRegistry();

    registerCoreServices(services, routes, navigation);
    translations.add(CORE_NAMESPACE, {
      en: () => import("@zovuh/react-core/ui/i18n/en"),
      "pt-BR": () => import("@zovuh/react-core/ui/i18n/pt-BR"),
    });

    timed(timings, debug, "register", platform.id, () =>
      runPhase("platform_register_failed", platform.id, () => platform.services(services)),
    );

    const {activeEager, activeLazy, enabledById} = selectActiveModules(ordered, services);
    assertLazyPrefixes(activeLazy);

    for (const module of activeEager) {
      timed(timings, debug, "register", module.id, () =>
        runPhase("module_register_failed", module.id, () => {
          module.services?.(services);
          module.routes?.forEach((route) => routes.add(route, module.id));
          module.navigation?.forEach((item) => navigation.add(item, module.id));
          if (module.translations) {
            translations.add(module.id, module.translations, {eager: !module.lazyTranslations});
          }
        }),
      );
    }

    for (const module of activeLazy) {
      module.navigation?.forEach((item) => navigation.add(item, module.id));
    }

    validateModuleContract(activeEager, {
      defaultLocale: this.options.i18n.defaultLocale,
      strictAccessAlignment: debug,
    });
    for (const module of activeLazy) {
      validateLazyDescriptor(module);
    }

    const needsPolicy =
      activeEager.some(declaresAccess) || activeLazy.some((module) => declaresAccess({navigation: module.navigation}));
    if (needsPolicy && !services.has(AccessPolicyToken)) {
      throw new AppError(
        "access_policy_missing",
        "Some routes or navigation items declare `access`, but no module registers an AccessPolicy.",
      );
    }

    const localization = Localization.start(this.options.i18n, translations);
    services.value(LocalizationToken, localization);
    services.seal();

    const context = {services};
    const timeoutMs = this.options.bootTimeoutMs;
    await timedAsync(timings, debug, "boot", platform.id, () =>
      boot("platform", platform.id, platform.boot, context, timeoutMs),
    );
    const bootModule = (module: ModuleDefinition) => boot("module", module.id, module.boot, context, timeoutMs);

    if (this.options.bootMode === "sequential") {
      for (const module of activeEager) {
        await timedAsync(timings, debug, "boot", module.id, () => bootModule(module));
      }
    } else {
      for (const level of groupByDependencyLevel(activeEager)) {
        await bootLevel(level, timings, debug, bootModule);
      }
    }

    await localization.ready;

    for (const entry of timings.filter((timing) => timing.phase === "boot")) {
      telemetryOf(services).track({type: "boot", owner: entry.owner, ms: entry.ms});
    }

    const ErrorBoundary =
      this.options.ErrorBoundary ?? createRouteErrorBoundary(this.options.resolveHome ?? (() => "/"), {debug});
    const Fallback = this.options.HydrateFallback ?? HydrateFallback;

    const routeOptions = {
      HydrateFallback: Fallback,
      ErrorBoundary,
      guard: (requirement: AccessRequirement) => accessGuard(services, requirement),
      // Covers eager `lazyTranslations` and namespaces registered when a lazy module loads.
      prepare: (route: RouteDefinition) => {
        const owner = routes.ownerOf(route);
        return owner !== undefined && translations.has(owner) ? localization.ensureNamespaces([owner]) : undefined;
      },
    };

    const runtime = new ModuleRuntime(
      {
        container: services,
        routes,
        navigation,
        translations,
        localization,
        routeOptions,
        defaultLocale: this.options.i18n.defaultLocale,
        debug,
        bootTimeoutMs: timeoutMs,
        strictAccessAlignment: debug,
      },
      timings,
    );
    runtime.registerPending(activeLazy);
    for (const module of activeEager) {
      for (const route of module.routes ?? []) {
        if (route.layout) {
          runtime.rememberLayoutKeys([route.layout.key]);
        }
      }
    }
    for (const module of activeEager) {
      runtime.booted.push(module);
    }

    const hasLazy = activeLazy.length > 0;
    const routeObjects = buildRouteObjects(routes.routes(), routeOptions, {includeNotFound: !hasLazy});
    // React Router rejects an empty tree; a lone `/` still misses `/news`, so fog-of-war can run.
    if (routeObjects.length === 0) {
      routeObjects.push({
        id: "zovuh-empty",
        path: "/",
        Component: () => null,
        HydrateFallback: Fallback,
        ErrorBoundary,
      });
    }

    const createRouter =
      this.options.createRouter ?? ((objects, routerOptions) => createBrowserRouter(objects, routerOptions));

    let notFoundPatched = false;
    const patchRoutesOnNavigation: PatchRoutesOnNavigationFunction | undefined = hasLazy
      ? async ({path, patch}) => {
          const discovered = await runtime.discover(path, patch);
          if (discovered) {
            return;
          }
          if (!notFoundPatched) {
            notFoundPatched = true;
            patch(null, [notFoundRouteObject(Fallback, ErrorBoundary)]);
          }
        }
      : undefined;

    const router = createRouter(routeObjects, patchRoutesOnNavigation ? {patchRoutesOnNavigation} : undefined);
    runtime.attachRouter(router);
    // Hover/focus prefetch of a nav stub whose module is still closed: load it, then warm its chunks.
    routes.setMissHandler((pathname) => {
      const match = runtime.findByPath(pathname);
      if (!match || runtime.isLoaded(match.id)) {
        return;
      }
      void runtime
        .loadModule(match.id)
        .then(() => {
          routes.prefetch(pathname);
        })
        .catch(() => undefined);
    });

    // Fog-of-war only runs on a miss; deep-link the initial URL into a lazy prefix explicitly.
    if (hasLazy) {
      const match = runtime.findByPath(router.state.location.pathname);
      if (match) {
        await runtime.loadModule(match.id);
      }
    }

    const moduleStates = ordered.map((module) => ({
      id: module.id,
      dependsOn: (module.dependsOn ?? []).map((dep) => dep.id),
      enabled: enabledById.get(module.id) === true,
      lazy: isLazyModule(module),
      loaded: isEagerModule(module) ? enabledById.get(module.id) === true : false,
    }));

    const i18nConfig = this.options.i18n;
    const snapshot: ApplicationSnapshot = {
      platformId: platform.id,
      get modules() {
        return moduleStates.map((state) => ({
          id: state.id,
          dependsOn: state.dependsOn,
          enabled: state.enabled,
          lazy: state.lazy,
          loaded: state.lazy ? runtime.isLoaded(state.id) : state.loaded,
        }));
      },
      get routes() {
        return routes.pageEntries();
      },
      get navigation() {
        return navigation.inspectEntries();
      },
      get services() {
        return services.tokenNames();
      },
      get i18n() {
        return {
          defaultLocale: i18nConfig.defaultLocale,
          supportedLocales: i18nConfig.supportedLocales,
          namespaces: translations.namespaces(),
        };
      },
      get boot() {
        return timings;
      },
    };

    if (debug) {
      console.info("[zovuh] application built", {
        platformId: snapshot.platformId,
        modules: [...snapshot.modules],
        routes: [...snapshot.routes],
        navigation: [...snapshot.navigation],
        services: [...snapshot.services],
        i18n: snapshot.i18n,
        boot: [...snapshot.boot],
      });
    }

    return new Application(
      services,
      router,
      localization,
      this.options.providers,
      {
        platform,
        get modules() {
          return runtime.booted;
        },
        onMount: this.options.onMount,
        onDispose: this.options.onDispose,
      },
      snapshot,
      debug,
      runtime,
    );
  }

  private assertNotBuilt(): void {
    if (this.built) {
      throw new AppError("application_already_built", "An ApplicationBuilder can only build once.");
    }
  }
}

/** Services every application has, whatever its modules. */
function registerCoreServices(services: ServiceContainer, routes: RouteRegistry, navigation: NavigationRegistry): void {
  services.value(RoutePrefetcherToken, routes).value(NavigationToken, navigation);
}

/** Route middleware: asks the `AccessPolicy` before any loader or chunk of the route runs. */
function accessGuard(services: ServiceResolver, requirement: AccessRequirement): MiddlewareFunction {
  return async ({request}) => {
    const decision = await services.resolve(AccessPolicyToken).authorize(requirement, new URL(request.url));

    if (decision.type === "redirect") {
      throw redirect(decision.to);
    }
    if (decision.type === "forbidden") {
      telemetryOf(services).track({
        type: "access_denied",
        requirement,
        url: request.url,
      });
      throw data(null, {status: 403});
    }
  };
}

function runPhase(code: string, owner: string, phase: () => void): void {
  try {
    phase();
  } catch (cause) {
    throw new AppError(code, `"${owner}" failed: ${messageOf(cause)}`, {cause});
  }
}

async function boot(
  kind: "platform" | "module",
  owner: string,
  hook: BootHook | undefined,
  context: Parameters<BootHook>[0],
  timeoutMs: number | undefined,
): Promise<void> {
  if (!hook) {
    return;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const running = Promise.resolve().then(() => hook(context));
    if (timeoutMs === undefined) {
      await running;
      return;
    }
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new AppError(`${kind}_boot_timeout`, `"${owner}" did not finish booting in ${timeoutMs}ms.`)),
        timeoutMs,
      );
    });
    running.catch(() => undefined);
    await Promise.race([running, timeout]);
  } catch (cause) {
    if (cause instanceof AppError && cause.code === `${kind}_boot_timeout`) {
      throw cause;
    }
    throw new AppError(`${kind}_boot_failed`, `"${owner}" failed to boot: ${messageOf(cause)}`, {cause});
  } finally {
    clearTimeout(timer);
  }
}

async function bootLevel(
  level: readonly ModuleDefinition[],
  timings: BootTiming[],
  debug: boolean,
  bootModule: (module: ModuleDefinition) => Promise<void>,
): Promise<void> {
  const local = level.map((): BootTiming[] => []);
  const results = await Promise.allSettled(
    level.map((module, index) => timedAsync(local[index] ?? [], debug, "boot", module.id, () => bootModule(module))),
  );

  local.forEach((entries) => timings.push(...entries));

  for (const result of results) {
    if (result.status === "rejected") {
      throw result.reason;
    }
  }
}

function timed(timings: BootTiming[], debug: boolean, phase: string, owner: string, run: () => void): void {
  if (!debug) {
    run();
    return;
  }
  const started = performance.now();
  try {
    run();
  } finally {
    timings.push({phase, owner, ms: Number((performance.now() - started).toFixed(2))});
  }
}

async function timedAsync(
  timings: BootTiming[],
  debug: boolean,
  phase: string,
  owner: string,
  run: () => Promise<void>,
): Promise<void> {
  if (!debug) {
    await run();
    return;
  }
  const started = performance.now();
  try {
    await run();
  } finally {
    timings.push({phase, owner, ms: Number((performance.now() - started).toFixed(2))});
  }
}

function selectActiveModules(
  modules: readonly AnyModuleDefinition[],
  services: ServiceResolver,
): {
  activeEager: ModuleDefinition[];
  activeLazy: LazyModuleDefinition[];
  enabledById: ReadonlyMap<string, boolean>;
} {
  const enabledById = new Map<string, boolean>();
  const activeEager: ModuleDefinition[] = [];
  const activeLazy: LazyModuleDefinition[] = [];

  for (const module of modules) {
    const on = readEnabled(module, services);
    if (on) {
      for (const dependency of module.dependsOn ?? []) {
        if (enabledById.get(dependency.id) !== true) {
          throw new AppError(
            "module_dependency_disabled",
            `Module "${module.id}" depends on "${dependency.id}", which is disabled.`,
          );
        }
      }
      if (isLazyModule(module)) {
        activeLazy.push(module);
      } else {
        activeEager.push(module);
      }
    }
    enabledById.set(module.id, on);
  }

  return {activeEager, activeLazy, enabledById};
}

function readEnabled(module: AnyModuleDefinition, services: ServiceResolver): boolean {
  const gate = module.enabled;
  if (gate === undefined || gate === true) {
    return true;
  }
  if (gate === false) {
    return false;
  }
  try {
    return gate(services);
  } catch (cause) {
    throw new AppError("module_gate_failed", `Module "${module.id}" gate failed: ${messageOf(cause)}`, {cause});
  }
}

function assertLazyPrefixes(modules: readonly LazyModuleDefinition[]): void {
  for (let i = 0; i < modules.length; i++) {
    const left = modules[i]!;
    if (left.routePrefixes.length === 0) {
      throw new AppError("module_prefix_missing", `Lazy module "${left.id}" must declare at least one routePrefix.`);
    }
    for (const prefix of left.routePrefixes) {
      if (normalizePath(prefix) === "/") {
        throw new AppError("module_prefix_invalid", `Lazy module "${left.id}" cannot use routePrefix "/".`);
      }
    }
    for (let j = i + 1; j < modules.length; j++) {
      const right = modules[j]!;
      for (const a of left.routePrefixes) {
        for (const b of right.routePrefixes) {
          if (prefixesOverlap(a, b)) {
            throw new AppError(
              "module_prefix_overlap",
              `Lazy modules "${left.id}" and "${right.id}" have overlapping routePrefixes ("${normalizePath(a)}" / "${normalizePath(b)}").`,
            );
          }
        }
      }
    }
  }
}

function validateLazyDescriptor(module: LazyModuleDefinition): void {
  for (const item of module.navigation ?? []) {
    if (item.slots.length === 0) {
      throw new AppError(
        "nav_slot_missing",
        `Navigation item "${item.id}" in module "${module.id}" must declare at least one slot.`,
      );
    }
  }
}

function telemetryOf(services: ServiceResolver) {
  return services.has(TelemetryToken) ? services.resolve(TelemetryToken) : silentTelemetry;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
