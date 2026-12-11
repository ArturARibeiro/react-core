import type {AccessRequirement} from "@zovuh/react-core/access";

import type {RouteModuleLoader} from "./RouteModule.js";

/**
 * A layout route wrapping pages (it renders an `<Outlet />`). A layout with
 * `access` gates a whole region (e.g. `/admin` requires kind ≥ admin).
 *
 * The definition holds only the key, the access rule and the loader: importing
 * it does not pull the layout component into the importing chunk.
 */
export type LayoutDefinition = {
  readonly key: string;
  readonly access?: AccessRequirement;
  readonly lazy: RouteModuleLoader;
};

export function defineLayout(layout: LayoutDefinition): LayoutDefinition {
  return Object.freeze({...layout});
}
