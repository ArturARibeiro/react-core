import {createToken} from "@zovuh/react-core/di";

import type {AccessRequirement} from "./AccessRequirement.js";

export type AccessDecision =
  | {readonly type: "granted"}
  /** Not signed in (or session expired): go to `to`, typically the login page. */
  | {readonly type: "redirect"; readonly to: string}
  /** Signed in, but not allowed. */
  | {readonly type: "forbidden"};

/**
 * Decides access to routes and navigation. The core only enforces it; the
 * identity module implements it (session + `/admin/me` permissions).
 */
export interface AccessPolicy {
  /** Route guard: may load the session/permissions before deciding. `url` is the URL being visited. */
  authorize(requirement: AccessRequirement, url: URL): Promise<AccessDecision>;
  /** Synchronous check with what is known now (false when unknown). Used to filter navigation. */
  can(requirement: AccessRequirement): boolean;
  /** Notifies when what `can()` answers may have changed (sign-in, scope change…). */
  subscribe(listener: () => void): () => void;
  /** Opaque value that changes whenever `can()` may answer differently. */
  snapshot(): unknown;
}

export const AccessPolicyToken = createToken<AccessPolicy>("AccessPolicy");
