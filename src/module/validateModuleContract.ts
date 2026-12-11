import {AppError} from "@zovuh/react-core/error";
import type {Locale} from "@zovuh/react-core/i18n";
import type {NavigationItem} from "@zovuh/react-core/navigation";
import {
  type ChildRouteDefinition,
  createPatternMatcher,
  isDynamicPath,
  joinPath,
  normalizePath,
  pathnameOf,
  type RouteDefinition,
} from "@zovuh/react-core/routing";

import type {ModuleDefinition} from "./ModuleDefinition.js";

export type ModuleContractOptions = {
  readonly defaultLocale: Locale;
  /** When true, nav/route access mismatches throw instead of only warning. */
  readonly strictAccessAlignment: boolean;
};

type RouteAccess = {
  readonly path: string;
  readonly access: boolean;
  readonly moduleId: string;
};

/**
 * Validates contributions after modules are registered into the registries.
 * Throws `AppError` for hard contract breaks; logs warnings for soft ones.
 */
export function validateModuleContract(modules: readonly ModuleDefinition[], options: ModuleContractOptions): void {
  for (const module of modules) {
    validateTranslations(module, options.defaultLocale);
    validateNavigation(module);
  }

  alignRouteAndNavAccess(modules, options.strictAccessAlignment);
}

function validateTranslations(module: ModuleDefinition, defaultLocale: Locale): void {
  if (!module.translations) {
    return;
  }
  if (!module.translations[defaultLocale]) {
    throw new AppError(
      "translations_locale_missing",
      `Module "${module.id}" translations omit the app default locale "${defaultLocale}".`,
    );
  }
}

function validateNavigation(module: ModuleDefinition): void {
  for (const item of module.navigation ?? []) {
    assertRootSlots(item, module.id);
  }
}

function assertRootSlots(item: NavigationItem, moduleId: string): void {
  if (item.slots.length === 0) {
    throw new AppError(
      "nav_slot_missing",
      `Navigation item "${item.id}" in module "${moduleId}" must declare at least one slot.`,
    );
  }
}

function alignRouteAndNavAccess(modules: readonly ModuleDefinition[], strict: boolean): void {
  const routesByPath = new Map<string, RouteAccess>();

  for (const module of modules) {
    for (const route of module.routes ?? []) {
      collectRouteAccess(route, normalizePath(route.path), module.id, routesByPath);
    }
  }

  for (const module of modules) {
    for (const item of module.navigation ?? []) {
      walkNav(item, module.id, routesByPath, strict);
    }
  }
}

function collectRouteAccess(
  route: RouteDefinition | ChildRouteDefinition,
  path: string,
  moduleId: string,
  into: Map<string, RouteAccess>,
): void {
  const children = route.children ?? [];
  const hasIndex = children.some((child) => child.index);

  if (!hasIndex) {
    into.set(path, {path, access: Boolean(route.access), moduleId});
  }

  for (const child of children) {
    const childPath = child.index ? path : joinPath(path, child.path);
    collectRouteAccess(child, childPath, moduleId, into);
  }
}

function walkNav(
  item: NavigationItem,
  moduleId: string,
  routesByPath: Map<string, RouteAccess>,
  strict: boolean,
): void {
  const path = pathnameOf(item.to);
  const route = routesByPath.get(path) ?? routesByPath.get(dynamicRouteMatcher(routesByPath)(path) ?? "");
  if (route) {
    const navHasAccess = Boolean(item.access);
    if (navHasAccess !== route.access) {
      const message =
        `Navigation "${item.id}" (${moduleId}) and route "${path}" (${route.moduleId}) ` +
        `disagree on access (nav=${navHasAccess}, route=${route.access}).`;
      if (strict) {
        throw new AppError("nav_access_mismatch", message);
      }
      console.warn(`[zovuh:nav_access_mismatch] ${message}`);
    }
  }

  item.children?.forEach((child) => walkNav(child, moduleId, routesByPath, strict));
}

/** Matcher for the route patterns with `:param` / `*` segments, built once per map. */
const matcherCache = new WeakMap<Map<string, RouteAccess>, (pathname: string) => string | undefined>();
function dynamicRouteMatcher(routesByPath: Map<string, RouteAccess>): (pathname: string) => string | undefined {
  let matcher = matcherCache.get(routesByPath);
  if (!matcher) {
    matcher = createPatternMatcher(Array.from(routesByPath.keys()).filter(isDynamicPath));
    matcherCache.set(routesByPath, matcher);
  }
  return matcher;
}
