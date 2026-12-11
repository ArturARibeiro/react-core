import {
  accessGranted,
  type AccessPolicy,
  type AccessRequirement,
  type AccessSubject,
  type PrincipalKind,
} from "@zovuh/react-core/access";

import {NewsPermission} from "./permissions";

const rank: readonly PrincipalKind[] = ["user", "admin"];

function isKindAtLeast(actual: PrincipalKind, required: PrincipalKind): boolean {
  return rank.indexOf(actual) >= rank.indexOf(required);
}

export const principals = {
  user: {kind: "user", permissions: [NewsPermission.View]},
  editor: {kind: "user", permissions: [NewsPermission.Publish]},
  admin: {kind: "admin", permissions: [NewsPermission.View]},
} as const satisfies Record<string, AccessSubject>;

export type PrincipalMode = "anonymous" | keyof typeof principals;

/** In-memory session for the reference host. A real app loads this from `AuthSession`. */
export class DemoPolicy implements AccessPolicy {
  mode: PrincipalMode = "anonymous";
  private principal: AccessSubject | undefined;
  private readonly listeners = new Set<() => void>();
  private version = 0;

  use(mode: PrincipalMode): void {
    this.mode = mode;
    this.principal = mode === "anonymous" ? undefined : principals[mode];
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  async authorize(requirement: AccessRequirement, url: URL) {
    if (!this.principal) {
      return {type: "redirect", to: `/login?next=${encodeURIComponent(url.pathname)}`} as const;
    }
    return this.can(requirement) ? ({type: "granted"} as const) : ({type: "forbidden"} as const);
  }

  can(requirement: AccessRequirement): boolean {
    return accessGranted(requirement, this.principal, isKindAtLeast);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): number {
    return this.version;
  }
}

export const policy = new DemoPolicy();
