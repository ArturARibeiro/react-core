import type {SessionPrincipal, SessionState} from "./AuthSession.js";

/** Observable session state shared by the platform adapters. */
export class SessionStateStore {
  private current: SessionState = {status: "unknown"};
  private readonly listeners = new Set<() => void>();

  get(): SessionState {
    return this.current;
  }

  set(next: SessionState): SessionState {
    if (!sameState(this.current, next)) {
      this.current = next;
      this.listeners.forEach((listener) => listener());
    }
    return next;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

function sameState(a: SessionState, b: SessionState): boolean {
  if (a.status !== b.status) {
    return false;
  }
  if (a.status !== "authenticated" || b.status !== "authenticated") {
    return true;
  }
  return samePrincipal(a.principal, b.principal);
}

function samePrincipal(a: SessionPrincipal, b: SessionPrincipal): boolean {
  const left = a as unknown as Record<string, unknown>;
  const right = b as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) {
    if (left[key] !== right[key]) {
      return false;
    }
  }
  return true;
}
