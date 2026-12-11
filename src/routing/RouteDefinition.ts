import type {AccessRequirement} from "@zovuh/react-core/access";

import type {LayoutDefinition} from "./LayoutDefinition.js";
import type {RouteModuleLoader} from "./RouteModule.js";

type RouteBase = {
  /**
   * Checked (by the `AccessPolicy`) before any loader of this route or its children runs.
   * The route's chunk may be fetched in parallel with the check; do not rely on this
   * to keep code away from a user (the bundle is public), only data.
   */
  readonly access?: AccessRequirement;
  readonly lazy: RouteModuleLoader;
  /** Nested routes, rendered in this route's `<Outlet />`. */
  readonly children?: readonly ChildRouteDefinition[];
};

/** A nested route: a path relative to its parent (`":newsId"`), or the parent's index page. */
export type ChildRouteDefinition = RouteBase &
  ({readonly path: string; readonly index?: never} | {readonly index: true; readonly path?: never});

/** A top-level route contributed by a module. */
export type RouteDefinition = RouteBase & {
  /** Absolute path, e.g. `"/admin/news"`. */
  readonly path: string;
  /** Pages sharing a layout are nested under a single layout route. */
  readonly layout?: LayoutDefinition;
};
