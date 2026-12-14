import {useMemo, useSyncExternalStore} from "react";

import {type AccessPolicy, AccessPolicyToken} from "@zovuh/react-core/access";
import type {ServiceResolver} from "@zovuh/react-core/di";
import {
  type NavigationBadge,
  NavigationBadgeSourceToken,
  type NavigationItem,
  type NavigationSlot,
  NavigationToken,
} from "@zovuh/react-core/navigation";

import {useServices} from "./useService.js";

const noPolicy = {subscribe: () => () => {}, snapshot: () => null};

/** Items the policy allows. A section (item with children) left with no visible child is dropped too. */
function filterByAccess(items: readonly NavigationItem[], policy: AccessPolicy | undefined): NavigationItem[] {
  return items
    .filter((item) => !item.access || (policy?.can(item.access) ?? false))
    .flatMap((item) => {
      if (!item.children || item.children.length === 0) {
        return [item];
      }
      const children = filterByAccess(item.children, policy);
      return children.length > 0 ? [{...item, children}] : [];
    });
}

function resolvePolicy(services: ServiceResolver): AccessPolicy | undefined {
  return services.has(AccessPolicyToken) ? services.resolve(AccessPolicyToken) : undefined;
}

/**
 * Navigation items contributed by modules to `slot`, sorted by `order` and
 * filtered by the `AccessPolicy`. Re-renders when the policy or the contributions change.
 */
export function useNavigation(slot: NavigationSlot): readonly NavigationItem[] {
  const services = useServices();
  const policy = resolvePolicy(services);
  const navigation = services.resolve(NavigationToken);

  const store = useMemo(() => {
    const source = policy ?? noPolicy;
    return {
      subscribe: (listener: () => void) => {
        const offPolicy = source.subscribe(listener);
        const offNav = navigation.subscribe(listener);
        return () => {
          offPolicy();
          offNav();
        };
      },
      // One primitive: a fresh array each call would loop forever with useSyncExternalStore.
      snapshot: () => `${String(source.snapshot())}\0${String(navigation.snapshot())}`,
    };
  }, [policy, navigation]);

  const version = useSyncExternalStore(store.subscribe, store.snapshot);
  const items = navigation.items(slot);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` is the invalidation signal.
  return useMemo(() => filterByAccess(items, policy), [items, policy, version]);
}

/**
 * Badge for a navigation item: live `NavigationBadgeSource` wins over the static
 * `NavigationItem.badge` when both exist.
 */
const emptyBadgeSource = {
  subscribe: () => () => undefined,
  snapshot: () => null as unknown,
  get: (_itemId: string): NavigationBadge | undefined => undefined,
};

export function useNavigationBadge(itemId: string, fallback?: NavigationBadge): NavigationBadge | undefined {
  const services = useServices();
  const source = services.has(NavigationBadgeSourceToken) ? services.resolve(NavigationBadgeSourceToken) : undefined;
  // Bind: useSyncExternalStore calls these as bare functions, which drops `this` on a class.
  const store = useMemo(
    () =>
      source
        ? {
            subscribe: source.subscribe.bind(source),
            snapshot: source.snapshot.bind(source),
            get: source.get.bind(source),
          }
        : emptyBadgeSource,
    [source],
  );
  useSyncExternalStore(store.subscribe, store.snapshot);
  return store.get(itemId) ?? fallback;
}
