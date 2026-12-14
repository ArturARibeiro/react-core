import {createElement, StrictMode} from "react";
import {createRoot, type RootOptions} from "react-dom/client";
import type {DataRouter} from "react-router";

import type {ServiceContainer, ServiceResolver} from "@zovuh/react-core/di";
import type {ApplicationSnapshot} from "@zovuh/react-core/diagnostics";
import {AppError} from "@zovuh/react-core/error";
import type {Localization} from "@zovuh/react-core/i18n";
import type {BootContext, ModuleDefinition, PlatformDefinition} from "@zovuh/react-core/module";
import {type AppProviders, AppRoot} from "@zovuh/react-core/ui";

import type {ModuleRuntime} from "./ModuleRuntime.js";

export type ApplicationLifecycle = {
  readonly platform: PlatformDefinition;
  readonly modules: readonly ModuleDefinition[];
  readonly onMount?: (app: Application) => void | Promise<void>;
  readonly onDispose?: (app: Application) => void | Promise<void>;
};

export type MountOptions = Pick<
  RootOptions,
  "onUncaughtError" | "onCaughtError" | "onRecoverableError" | "identifierPrefix"
> & {
  /** Wraps the tree in `<StrictMode>`. Defaults to `true`; turn it off to profile or to avoid double effects. */
  readonly strictMode?: boolean;
};

/** A built, ready-to-render application. Create it with `createApplication()`. */
export class Application {
  readonly services: ServiceResolver;
  readonly router: DataRouter;
  readonly localization: Localization;
  readonly providers: AppProviders | undefined;
  /** When true, `AppRoot` renders the diagnostics overlay from `inspect()`. */
  readonly debug: boolean;
  private readonly container: ServiceContainer;
  private readonly lifecycle: ApplicationLifecycle;
  private readonly snapshot: ApplicationSnapshot;
  private readonly runtime: ModuleRuntime | undefined;
  private disposed = false;
  private mounted = false;

  constructor(
    container: ServiceContainer,
    router: DataRouter,
    localization: Localization,
    providers: AppProviders | undefined,
    lifecycle: ApplicationLifecycle,
    snapshot: ApplicationSnapshot,
    debug: boolean,
    runtime?: ModuleRuntime,
  ) {
    this.container = container;
    this.services = container;
    this.router = router;
    this.localization = localization;
    this.providers = providers;
    this.lifecycle = lifecycle;
    this.snapshot = snapshot;
    this.debug = debug;
    this.runtime = runtime;
  }

  /** Live view of what is composed (updates when a lazy module loads). */
  inspect(): ApplicationSnapshot {
    return this.snapshot;
  }

  /**
   * Loads a lazy module by id (no-op if already loaded). Prefer navigating to one of its
   * `routePrefixes`; call this to prefetch or from tests.
   */
  async loadModule(id: string): Promise<void> {
    if (this.disposed) {
      throw new AppError("application_disposed", "Cannot load a module on a disposed Application.");
    }
    if (!this.runtime) {
      throw new AppError("module_not_lazy", `Module "${id}" is not a pending lazy module.`);
    }
    await this.runtime.loadModule(id);
  }

  /**
   * Renders the app into `element`. A second call throws `application_already_mounted`.
   * The returned function unmounts and resolves when `dispose()` finishes.
   */
  mount(element: Element, options: MountOptions = {}): () => Promise<void> {
    if (this.disposed) {
      throw new AppError("application_disposed", "Cannot mount a disposed Application.");
    }
    if (this.mounted) {
      throw new AppError("application_already_mounted", "Application is already mounted.");
    }

    const {strictMode = true, ...rootOptions} = options;
    const root = createRoot(element, definedOnly(rootOptions));
    const tree = createElement(AppRoot, {app: this});
    root.render(strictMode ? createElement(StrictMode, null, tree) : tree);
    this.mounted = true;

    void Promise.resolve(this.lifecycle.onMount?.(this)).catch((error: unknown) => {
      console.error("[zovuh] onMount failed", error);
    });

    return async () => {
      if (this.mounted) {
        root.unmount();
        this.mounted = false;
      }
      await this.dispose();
    };
  }

  /**
   * Runs `onDispose`, then module hooks in reverse boot order (eager and lazy that loaded),
   * then the platform, then the router and the container. A hook that throws does not skip
   * the rest. Rejects with that step's error when only one failed, or `application_dispose_failed`
   * when several did.
   */
  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    const failures: AppError[] = [];
    const context: BootContext = {services: this.services};

    await capture(failures, "application_dispose_failed", "Application", () => this.lifecycle.onDispose?.(this));
    for (const module of [...this.lifecycle.modules].reverse()) {
      await capture(failures, "module_dispose_failed", module.id, () => module.dispose?.(context));
    }
    await capture(failures, "platform_dispose_failed", this.lifecycle.platform.id, () =>
      this.lifecycle.platform.dispose?.(context),
    );

    try {
      this.router.dispose();
    } catch (cause) {
      failures.push(
        new AppError("application_dispose_failed", `Router failed to dispose: ${messageOf(cause)}`, {cause}),
      );
    }

    try {
      await this.container.dispose();
    } catch (cause) {
      failures.push(
        new AppError("application_dispose_failed", `Container failed to dispose: ${messageOf(cause)}`, {cause}),
      );
    }

    if (failures.length === 1) {
      throw failures[0];
    }
    if (failures.length > 1) {
      throw new AppError("application_dispose_failed", failures.map((failure) => failure.message).join(" "), {
        cause: failures[0],
      });
    }
  }

  /** @internal */
  get wasMounted(): boolean {
    return this.mounted;
  }
}

async function capture(
  failures: AppError[],
  code: string,
  owner: string,
  run: () => void | Promise<void>,
): Promise<void> {
  try {
    await run();
  } catch (cause) {
    const detail = messageOf(cause);
    const message =
      code === "application_dispose_failed"
        ? "Application onDispose failed."
        : `"${owner}" failed to dispose: ${detail}`;
    failures.push(new AppError(code, message, {cause}));
  }
}

/** `createRoot` treats an explicit `undefined` option as set; pass only what the caller gave. */
function definedOnly<T extends object>(options: T): T {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as T;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
