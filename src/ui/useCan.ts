import {useMemo, useSyncExternalStore} from "react";

import {AccessPolicyToken, type AccessRequirement} from "@zovuh/react-core/access";

import {useServices} from "./useService.js";

const never = {subscribe: () => () => {}, snapshot: () => null, can: () => false};

/**
 * Whether the current principal meets `requirement` — to show or hide actions.
 * (The backend still enforces it; this only avoids offering what would be refused.)
 */
export function useCan(requirement: AccessRequirement): boolean {
  const services = useServices();
  const policy = services.has(AccessPolicyToken) ? services.resolve(AccessPolicyToken) : never;

  const store = useMemo(
    () => ({subscribe: policy.subscribe.bind(policy), snapshot: policy.snapshot.bind(policy)}),
    [policy],
  );
  useSyncExternalStore(store.subscribe, store.snapshot);

  return policy.can(requirement);
}
