import type {AccessPolicy} from "@zovuh/react-core/access";

import type {AuthSession} from "./AuthSession.js";

/**
 * Forwards session changes to the access policy so `useCan` / `useNavigation` re-render
 * after sign-in or sign-out. The policy must expose `notify()` (bump its `snapshot`).
 *
 * Call once from the identity module's `boot` after both ports are registered:
 *
 * ```ts
 * boot: ({services}) => {
 *   const stop = bindSessionToPolicy(
 *     services.resolve(AuthSessionToken),
 *     services.resolve(AccessPolicyToken) as AccessPolicy & {notify(): void},
 *   );
 *   // keep `stop` if you need to unsubscribe on dispose
 * }
 * ```
 */
export function bindSessionToPolicy(
  session: AuthSession,
  policy: AccessPolicy & {readonly notify: () => void},
): () => void {
  return session.subscribe(() => {
    policy.notify();
  });
}
