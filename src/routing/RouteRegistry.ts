import {AppError} from "@zovuh/react-core/error";

import type {LayoutDefinition} from "./LayoutDefinition.js";
import type {ChildRouteDefinition, RouteDefinition} from "./RouteDefinition.js";
import {createPatternMatcher, isDynamicPath, joinPath, normalizePath, pathnameOf} from "./paths.js";
import type {RouteModuleLoader} from "./RouteModule.js";
import type {RoutePrefetcher} from "./RoutePrefetcher.js";

type Page = {
  readonly owner: string;
  /** Chunks to load to render the page: its ancestors' and its own. */
  readonly chunks: readonly RouteModuleLoader[];
};

/** Collects the routes contributed by every module and validates them as they arrive. */
export class RouteRegistry implements RoutePrefetcher {
  private readonly definitions: RouteDefinition[] = [];
  private readonly pages = new Map<string, Page>();
  private readonly layouts = new Map<string, LayoutDefinition>();
  private readonly warmed = new Set<string>();
  private readonly owners = new Map<RouteDefinition, string>();
  private matchDynamic: ((pathname: string) => string | undefined) | undefined;
  /** Called when `prefetch` does not match a registered page (lazy modules still closed). */
  private onMiss: ((pathname: string) => void) | undefined;

  /** Not part of `RoutePrefetcher`. The builder uses it to load a lazy module, then prefetch again. */
  setMissHandler(handler: (pathname: string) => void): void {
    this.onMiss = handler;
  }

  /** The module that contributed `route`. */
  ownerOf(route: RouteDefinition): string | undefined {
    return this.owners.get(route);
  }

  add(route: RouteDefinition, owner: string): void {
    if (route.layout) {
      this.assertLayoutKeyIsUnique(route.layout);
    }

    // Validate the whole tree before storing anything, so a failure leaves the registry untouched.
    const pages = new Map<string, Page>();
    this.collectPages(route, normalizePath(route.path), [], owner, pages);

    this.definitions.push(route);
    this.owners.set(route, owner);
    pages.forEach((page, path) => this.pages.set(path, page));
    this.matchDynamic = undefined;
  }

  routes(): readonly RouteDefinition[] {
    return this.definitions;
  }

  /** Paths claimed by modules, for diagnostics. */
  pageEntries(): readonly {readonly path: string; readonly owner: string}[] {
    return Array.from(this.pages, ([path, page]) => ({path, owner: page.owner})).sort((a, b) =>
      a.path.localeCompare(b.path),
    );
  }

  /**
   * Warms the chunks of the page at `path` (a concrete URL such as `/news/42` also finds
   * `/news/:id`). Unknown paths do nothing. Repeated calls for the same page share one load.
   */
  prefetch(path: string): void {
    const pathname = pathnameOf(path);
    const key = this.pages.has(pathname) ? pathname : this.dynamicMatcher()(pathname);
    const page = key === undefined ? undefined : this.pages.get(key);

    if (key === undefined || !page) {
      this.onMiss?.(pathname);
      return;
    }

    if (this.warmed.has(key)) {
      return;
    }

    this.warmed.add(key);
    void Promise.all(page.chunks.map((chunk) => chunk())).catch(() => {
      // Allow a later retry (e.g. after a flaky network).
      this.warmed.delete(key);
    });
  }

  private dynamicMatcher(): (pathname: string) => string | undefined {
    this.matchDynamic ??= createPatternMatcher(Array.from(this.pages.keys()).filter(isDynamicPath));
    return this.matchDynamic;
  }

  private collectPages(
    route: RouteDefinition | ChildRouteDefinition,
    path: string,
    parentChunks: readonly RouteModuleLoader[],
    owner: string,
    into: Map<string, Page>,
  ): void {
    const chunks = [...parentChunks, route.lazy];
    const children = route.children ?? [];
    const hasIndex = children.some((child) => child.index);

    // A parent with an index child is reached through that child.
    if (!hasIndex) {
      this.claimPath(path, {owner, chunks}, into);
    }

    for (const child of children) {
      const childPath = child.index ? path : joinPath(path, child.path);
      this.collectPages(child, childPath, chunks, owner, into);
    }
  }

  private claimPath(path: string, page: Page, into: Map<string, Page>): void {
    const existing = this.pages.get(path) ?? into.get(path);

    if (existing) {
      throw new AppError(
        "route_duplicated",
        `Route "${path}" is registered by both "${existing.owner}" and "${page.owner}".`,
      );
    }

    into.set(path, page);
  }

  private assertLayoutKeyIsUnique(layout: LayoutDefinition): void {
    const known = this.layouts.get(layout.key);

    if (known && known !== layout) {
      throw new AppError("layout_key_conflict", `Two different layouts use the key "${layout.key}".`);
    }

    this.layouts.set(layout.key, layout);
  }
}
