import type {ServiceRegistry, ServiceResolver} from "@zovuh/react-core/di";
import type {TranslationLoaders} from "@zovuh/react-core/i18n";
import type {NavigationItem} from "@zovuh/react-core/navigation";
import type {Platform} from "@zovuh/react-core/platform";
import type {RouteDefinition} from "@zovuh/react-core/routing";

import type {BootContext} from "./BootContext.js";
import type {AnyModuleDefinition} from "./LazyModuleDefinition.js";

export type ServicesHook = (services: ServiceRegistry) => void;
export type BootHook = (context: BootContext) => void | Promise<void>;
export type DisposeHook = (context: BootContext) => void | Promise<void>;

/** A feature module: everything it contributes to the application, declared up front. */
export type ModuleDefinition = {
  readonly kind: "module";
  /** Unique id; also the i18n namespace of its translations. */
  readonly id: string;
  /**
   * Modules that must be registered (and booted) before this one. An eager module
   * cannot depend on a lazy one — the dependency would be needed at build time.
   */
  readonly dependsOn?: readonly AnyModuleDefinition[];
  /**
   * When `false`, or when the function returns `false`, the module stays in the
   * graph and the diagnostics snapshot but contributes no services, routes,
   * navigation or translations and is not booted. The function runs after the
   * platform has registered its services, so it can read `AppConfig`. An enabled
   * module cannot depend on a disabled one.
   */
  readonly enabled?: boolean | ((services: ServiceResolver) => boolean);
  /** Binds the module's ports to adapters. Runs before any service is resolved. */
  readonly services?: ServicesHook;
  readonly routes?: readonly RouteDefinition[];
  readonly navigation?: readonly NavigationItem[];
  readonly translations?: TranslationLoaders;
  /**
   * Loads this module's translations when one of its routes is about to render instead of
   * before the first render. Keeps startup short with many modules. Navigation labels and
   * anything shown outside the module's own pages stay untranslated until then, so leave it
   * off for modules whose strings appear in the shell. Defaults to `false`.
   */
  readonly lazyTranslations?: boolean;
  /** Runs after every service is registered, in dependency order. */
  readonly boot?: BootHook;
  /** Runs on application dispose, in reverse boot order. */
  readonly dispose?: DisposeHook;
};

/** The adapters for one runtime (browser, Capacitor…). Exactly one per application. */
export type PlatformDefinition = {
  readonly kind: "platform";
  readonly id: Platform;
  readonly services: ServicesHook;
  readonly boot?: BootHook;
  readonly dispose?: DisposeHook;
};

export function defineModule(module: Omit<ModuleDefinition, "kind">): ModuleDefinition {
  return Object.freeze({...module, kind: "module"});
}

export function definePlatform(platform: Omit<PlatformDefinition, "kind">): PlatformDefinition {
  return Object.freeze({...platform, kind: "platform"});
}
