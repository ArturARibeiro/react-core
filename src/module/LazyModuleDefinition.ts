import type {ServiceResolver} from "@zovuh/react-core/di";
import type {NavigationItem} from "@zovuh/react-core/navigation";

import type {ModuleDefinition} from "./ModuleDefinition.js";

/** Eager or lazy module as listed in `useModules` / `dependsOn`. */
export type AnyModuleDefinition = ModuleDefinition | LazyModuleDefinition;

/**
 * A module whose body is loaded the first time one of its `routePrefixes` is visited
 * (or when `app.loadModule(id)` runs). The descriptor stays in the entry bundle; the
 * `load` chunk does not, so `enabled: false` ships no module code.
 */
export type LazyModuleDefinition = {
  readonly kind: "lazy-module";
  /** Same id the loaded `ModuleDefinition` must declare. */
  readonly id: string;
  readonly dependsOn?: readonly AnyModuleDefinition[];
  /**
   * Same gate as `ModuleDefinition.enabled`. When false, `load` is never called and the
   * bundler can drop the chunk (use a real `() => import(...)` in `load`).
   */
  readonly enabled?: boolean | ((services: ServiceResolver) => boolean);
  /**
   * Path prefixes that trigger loading (e.g. `"/news"` matches `/news` and `/news/1`).
   * Must cover every page path the loaded module registers; prefixes of distinct lazy
   * modules must not overlap.
   */
  readonly routePrefixes: readonly string[];
  /**
   * Optional nav entries shown before the chunk loads (typically labels from the shell
   * namespace). When the module loads and declares the same `id`s, those stubs are kept.
   */
  readonly navigation?: readonly NavigationItem[];
  /** Dynamic import that resolves to the full `ModuleDefinition` with this `id`. */
  readonly load: () => Promise<ModuleDefinition>;
};

export function defineLazyModule(module: Omit<LazyModuleDefinition, "kind">): LazyModuleDefinition {
  return Object.freeze({...module, kind: "lazy-module"});
}

export function isLazyModule(module: AnyModuleDefinition): module is LazyModuleDefinition {
  return module.kind === "lazy-module";
}

export function isEagerModule(module: AnyModuleDefinition): module is ModuleDefinition {
  return module.kind === "module";
}
