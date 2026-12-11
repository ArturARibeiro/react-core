import {useMemo, useSyncExternalStore} from "react";

import {type AccessPolicy, AccessPolicyToken} from "@zovuh/react-core/access";
import type {ServiceResolver} from "@zovuh/react-core/di";
import {type NavigationItem, type NavigationSlot, NavigationToken} from "@zovuh/react-core/navigation";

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
 * filtered by the `AccessPolicy`. Re-renders when the policy changes.
 */
export function useNavigation(slot: NavigationSlot): readonly NavigationItem[] {
  const services = useServices();
  const policy = resolvePolicy(services);
  // Bound once per policy, so React does not resubscribe on every render.
  const store = useMemo(() => {
    const source = policy ?? noPolicy;
    return {subscribe: source.subscribe.bind(source), snapshot: source.snapshot.bind(source)};
  }, [policy]);

  // `snapshot()` changes whenever `can()` may answer differently, so it is the cache key.
  const version = useSyncExternalStore(store.subscribe, store.snapshot);
  const items = services.resolve(NavigationToken).items(slot);

  // Same reference while nothing relevant changed, so memoized consumers do not re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` is the invalidation signal.
  return useMemo(() => filterByAccess(items, policy), [items, policy, version]);
}
