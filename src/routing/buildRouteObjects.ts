import type {ComponentType} from "react";
import {data, type LoaderFunctionArgs, type MiddlewareFunction, type RouteObject} from "react-router";

import type {AccessRequirement} from "@zovuh/react-core/access";

import type {LayoutDefinition} from "./LayoutDefinition.js";
import type {ChildRouteDefinition, RouteDefinition} from "./RouteDefinition.js";
import type {RouteModule, RouteModuleLoader} from "./RouteModule.js";

export type RouteObjectOptions = {
  /** Rendered while the first matched route chunk loads. */
  readonly HydrateFallback: ComponentType;
  /** Rendered when a route throws, is forbidden, or its chunk fails to load. */
  readonly ErrorBoundary: ComponentType;
  /** Builds the middleware enforcing an access requirement (runs before any loader of the route). */
  readonly guard: (requirement: AccessRequirement) => MiddlewareFunction;
  /**
   * Runs alongside a page's `lazy` (and its children's): the route renders only after the
   * returned promise settles. The owner's lazy translations load here.
   */
  readonly prepare?: (route: RouteDefinition) => Promise<void> | undefined;
};

/**
 * Turns route definitions into the router tree: pages with a layout are nested
 * under one pathless layout route per layout; the others stay at the root.
 * A final catch-all route turns unknown URLs into a 404 handled by `ErrorBoundary`
 * unless `includeNotFound` is false (lazy modules use fog-of-war for 404 instead).
 */
export function buildRouteObjects(
  routes: readonly RouteDefinition[],
  options: RouteObjectOptions,
  flags: {readonly includeNotFound?: boolean} = {},
): RouteObject[] {
  const {HydrateFallback, ErrorBoundary} = options;
  const includeNotFound = flags.includeNotFound !== false;
  const root: RouteObject[] = [];
  const layoutRoutes = new Map<string, RouteObject[]>();

  for (const route of routes) {
    appendRoute(route, root, layoutRoutes, options);
  }

  if (includeNotFound) {
    root.push(notFoundRouteObject(HydrateFallback, ErrorBoundary));
  }

  return root;
}

/**
 * Route objects for one module, ready for `router.patchRoutes`. Pages that share a
 * layout already in the tree go into `intoLayout`; brand-new layouts and root pages
 * go into `root`.
 */
export function buildPatchForRoutes(
  routes: readonly RouteDefinition[],
  options: RouteObjectOptions,
  knownLayoutKeys: ReadonlySet<string>,
): {
  readonly root: RouteObject[];
  readonly intoLayout: readonly {readonly layoutKey: string; readonly children: RouteObject[]}[];
} {
  const root: RouteObject[] = [];
  const intoLayoutMap = new Map<string, RouteObject[]>();
  const newLayoutChildren = new Map<string, RouteObject[]>();
  const {HydrateFallback, ErrorBoundary} = options;

  for (const route of routes) {
    if (!route.layout) {
      root.push({...toRouteObject(route, options, route), HydrateFallback, ErrorBoundary});
      continue;
    }

    const key = route.layout.key;
    if (knownLayoutKeys.has(key)) {
      const children = intoLayoutMap.get(key) ?? [];
      children.push(pageInLayout(route, options));
      intoLayoutMap.set(key, children);
      continue;
    }

    let children = newLayoutChildren.get(key);
    if (!children) {
      children = [];
      newLayoutChildren.set(key, children);
      root.push(toLayoutObject(route.layout, children, options));
    }
    children.push(pageInLayout(route, options));
  }

  return {
    root,
    intoLayout: Array.from(intoLayoutMap, ([layoutKey, children]) => ({layoutKey, children})),
  };
}

export function notFoundRouteObject(HydrateFallback: ComponentType, ErrorBoundary: ComponentType): RouteObject {
  return {
    id: "not-found",
    path: "*",
    loader: () => {
      throw data(null, {status: 404});
    },
    HydrateFallback,
    ErrorBoundary,
  };
}

function appendRoute(
  route: RouteDefinition,
  root: RouteObject[],
  layoutRoutes: Map<string, RouteObject[]>,
  options: RouteObjectOptions,
): void {
  if (!route.layout) {
    root.push({...toRouteObject(route, options, route), HydrateFallback: options.HydrateFallback, ErrorBoundary: options.ErrorBoundary});
    return;
  }

  let children = layoutRoutes.get(route.layout.key);

  if (!children) {
    children = [];
    layoutRoutes.set(route.layout.key, children);
    root.push(toLayoutObject(route.layout, children, options));
  }

  children.push(pageInLayout(route, options));
}

/**
 * A page inside a layout: its 403 shows inside the layout (menu and header stay, e.g. to
 * leave an impersonated account), not instead of it. React Router sends a middleware error
 * to an ancestor's boundary, so the page's own guard runs in its loader, whose errors stay
 * at the page's boundary. The layout's guard is still middleware and runs first.
 *
 * A route with a static `loader` makes React Router ignore a `loader` returned by `lazy`.
 * So when the page is guarded, the guard loader also runs the page module's own `loader`
 * (after the guard grants access) and the `lazy` result is stripped of it. The page chunk
 * is still fetched in parallel with the guard: that is a performance detail, not a boundary.
 */
function pageInLayout(route: RouteDefinition, options: RouteObjectOptions): RouteObject {
  const {middleware: _unused, ...page} = toRouteObject({...route, access: undefined}, options, route);
  const guard = route.access ? options.guard(route.access) : undefined;
  const loadPage = withPrepare(route.lazy, options, route);

  if (!guard) {
    return {...page, ErrorBoundary: options.ErrorBoundary};
  }

  let loaded: Promise<RouteModule> | undefined;
  const loadModule = (): Promise<RouteModule> => {
    loaded ??= loadPage().catch((error: unknown) => {
      loaded = undefined; // let a later navigation retry a failed chunk
      throw error;
    });
    return loaded;
  };

  return {
    ...page,
    ErrorBoundary: options.ErrorBoundary,
    lazy: async () => {
      const {loader: _pageLoader, ...rest} = await loadModule();
      return rest;
    },
    loader: async (args: LoaderFunctionArgs) => {
      // The guard only reads `request`; middleware and loader arguments differ in `context`.
      await guard(args as unknown as Parameters<MiddlewareFunction>[0], async () => undefined);
      const {loader} = await loadModule();
      return loader ? loader(args) : null;
    },
  };
}

function toLayoutObject(layout: LayoutDefinition, children: RouteObject[], options: RouteObjectOptions): RouteObject {
  return {
    id: `layout:${layout.key}`,
    lazy: layout.lazy,
    middleware: guardsFor(layout.access, options),
    HydrateFallback: options.HydrateFallback,
    ErrorBoundary: options.ErrorBoundary,
    children,
  };
}

function toRouteObject(
  route: RouteDefinition | ChildRouteDefinition,
  options: RouteObjectOptions,
  owner: RouteDefinition,
): RouteObject {
  const common = {
    lazy: withPrepare(route.lazy, options, owner),
    middleware: guardsFor(route.access, options),
  };

  if ("index" in route && route.index) {
    return {...common, index: true};
  }

  return {
    ...common,
    path: route.path,
    children: route.children?.map((child) => toRouteObject(child, options, owner)),
  };
}

/** `load`, plus whatever the route's module needs ready before it renders (see `prepare`). */
function withPrepare(load: RouteModuleLoader, options: RouteObjectOptions, owner: RouteDefinition): RouteModuleLoader {
  const {prepare} = options;
  if (!prepare) {
    return load;
  }
  return async () => {
    const [module] = await Promise.all([load(), prepare(owner)]);
    return module;
  };
}

function guardsFor(
  access: AccessRequirement | undefined,
  options: RouteObjectOptions,
): MiddlewareFunction[] | undefined {
  return access ? [options.guard(access)] : undefined;
}
