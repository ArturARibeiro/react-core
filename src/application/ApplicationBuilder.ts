import type {ComponentType, ReactNode} from "react";
import {
  createBrowserRouter,
  data,
  type DataRouter,
  type MiddlewareFunction,
  redirect,
  type RouteObject,
} from "react-router";

import {AccessPolicyToken, type AccessRequirement} from "@zovuh/react-core/access";
import {ServiceContainer, type ServiceResolver} from "@zovuh/react-core/di";
import type {ApplicationSnapshot, BootTiming} from "@zovuh/react-core/diagnostics";
import {AppError} from "@zovuh/react-core/error";
import {type I18nConfig, Localization, LocalizationToken, TranslationRegistry} from "@zovuh/react-core/i18n";
import {
  type BootHook,
  type ModuleDefinition,
  type PlatformDefinition,
  resolveModuleGraph,
  validateModuleContract,
} from "@zovuh/react-core/module";
import {NavigationRegistry, NavigationToken} from "@zovuh/react-core/navigation";
import {buildRouteObjects, RoutePrefetcherToken, RouteRegistry} from "@zovuh/react-core/routing";
import {createRouteErrorBoundary, HydrateFallback, type ResolveHome} from "@zovuh/react-core/ui";

import {Application} from "./Application.js";
import {declaresAccess} from "./declaresAccess.js";

export type ApplicationOptions = {
  readonly i18n: I18nConfig;
  /** Router factory. Defaults to `createBrowserRouter`; tests pass `createMemoryRouter`. */
  readonly createRouter?: (routes: RouteObject[]) => DataRouter;
  /** Wraps the router tree (e.g. React Query's `QueryClientProvider`). */
  readonly providers?: (children: ReactNode) => ReactNode;
  readonly HydrateFallback?: ComponentType;
  readonly ErrorBoundary?: ComponentType;
  /** Home path for the default route error screen. Defaults to `"/"`. */
  readonly resolveHome?: ResolveHome;
  /** Collects boot timings and treats nav/route access mismatches as errors. */
  readonly debug?: boolean;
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
 * 3. register the remaining modules (factories are lazy, nothing is resolved yet);
 * 4. collect routes, navigation and translations (validated as they arrive);
 * 5. validate module contract, check AccessPolicy, load locale, seal the container;
 * 6. boot the platform, then each enabled module in dependency order;
 * 7. create the router.
 */
export class ApplicationBuilder {
  private readonly options: ApplicationOptions;
  private readonly modules: ModuleDefinition[] = [];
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

  useModules(modules: readonly ModuleDefinition[]): this {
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

    const {active, enabledById} = selectActiveModules(ordered, services);

    for (const module of active) {
      timed(timings, debug, "register", module.id, () =>
        runPhase("module_register_failed", module.id, () => {
          module.services?.(services);
          module.routes?.forEach((route) => routes.add(route, module.id));
          module.navigation?.forEach((item) => navigation.add(item, module.id));
          if (module.translations) {
            translations.add(module.id, module.translations);
          }
        }),
      );
    }

    validateModuleContract(active, {
      defaultLocale: this.options.i18n.defaultLocale,
      strictAccessAlignment: debug,
    });

    if (active.some(declaresAccess) && !services.has(AccessPolicyToken)) {
      throw new AppError(
        "access_policy_missing",
        "Some routes or navigation items declare `access`, but no module registers an AccessPolicy.",
      );
    }

    const localization = await Localization.create(this.options.i18n, translations);
    services.value(LocalizationToken, localization);
    services.seal();

    const context = {services};
    await timedAsync(timings, debug, "boot", platform.id, () =>
      boot("platform_boot_failed", platform.id, platform.boot, context),
    );
    for (const module of active) {
      await timedAsync(timings, debug, "boot", module.id, () =>
        boot("module_boot_failed", module.id, module.boot, context),
      );
    }

    const ErrorBoundary =
      this.options.ErrorBoundary ?? createRouteErrorBoundary(this.options.resolveHome ?? (() => "/"), {debug});
    const Fallback = this.options.HydrateFallback ?? HydrateFallback;

    const createRouter = this.options.createRouter ?? ((objects) => createBrowserRouter(objects));
    const router = createRouter(
      buildRouteObjects(routes.routes(), {
        HydrateFallback: Fallback,
        ErrorBoundary,
        guard: (requirement) => accessGuard(services, requirement),
      }),
    );

    const snapshot: ApplicationSnapshot = {
      platformId: platform.id,
      modules: ordered.map((module) => ({
        id: module.id,
        dependsOn: (module.dependsOn ?? []).map((dep) => dep.id),
        enabled: enabledById.get(module.id) === true,
      })),
      routes: routes.pageEntries(),
      navigation: navigation.inspectEntries(),
      services: services.tokenNames(),
      i18n: {
        defaultLocale: this.options.i18n.defaultLocale,
        supportedLocales: this.options.i18n.supportedLocales,
        namespaces: translations.namespaces(),
      },
      boot: timings,
    };

    if (debug) {
      console.info("[zovuh] application built", snapshot);
    }

    return new Application(
      services,
      router,
      localization,
      this.options.providers,
      {
        platform,
        modules: active,
        onMount: this.options.onMount,
        onDispose: this.options.onDispose,
      },
      snapshot,
      debug,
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
  code: string,
  owner: string,
  hook: BootHook | undefined,
  context: Parameters<BootHook>[0],
): Promise<void> {
  try {
    await hook?.(context);
  } catch (cause) {
    throw new AppError(code, `"${owner}" failed to boot: ${messageOf(cause)}`, {cause});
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

/**
 * A module is on unless `enabled` is false or returns false. The predicate runs
 * after the platform has registered its services. An enabled module cannot
 * depend on one that was turned off.
 */
function selectActiveModules(
  modules: readonly ModuleDefinition[],
  services: ServiceResolver,
): {active: ModuleDefinition[]; enabledById: ReadonlyMap<string, boolean>} {
  const enabledById = new Map<string, boolean>();
  const active: ModuleDefinition[] = [];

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
      active.push(module);
    }
    enabledById.set(module.id, on);
  }

  return {active, enabledById};
}

function readEnabled(module: ModuleDefinition, services: ServiceResolver): boolean {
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

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
