import type {ComponentType} from "react";

import type {RouteModuleLoader} from "./RouteModule.js";

/**
 * A lazy page for `RouteDefinition.lazy`: loads the chunk and picks the named
 * component. The name is checked against the module's exports.
 *
 * ```ts
 * lazy: page(() => import("./pages/admin/NewsListPage"), "NewsListPage")
 * ```
 */
export function page<K extends string, M extends Record<K, ComponentType>>(
  load: () => Promise<M>,
  name: K,
): RouteModuleLoader {
  return async () => ({Component: (await load())[name]});
}
