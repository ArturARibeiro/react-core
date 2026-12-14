import type {ModuleDefinition} from "@zovuh/react-core/module";
import type {NavigationItem} from "@zovuh/react-core/navigation";
import type {ChildRouteDefinition, RouteDefinition} from "@zovuh/react-core/routing";

const routeDeclares = (route: RouteDefinition | ChildRouteDefinition): boolean =>
  Boolean(route.access) ||
  ("layout" in route && Boolean(route.layout?.access)) ||
  (route.children ?? []).some(routeDeclares);

const itemDeclares = (item: NavigationItem): boolean =>
  Boolean(item.access) || (item.children ?? []).some(itemDeclares);

/** True when a module gates a route, a layout or a navigation item, so an `AccessPolicy` must exist. */
export function declaresAccess(module: Pick<ModuleDefinition, "routes" | "navigation">): boolean {
  return (module.routes ?? []).some(routeDeclares) || (module.navigation ?? []).some(itemDeclares);
}
