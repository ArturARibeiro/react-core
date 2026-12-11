declare const serviceType: unique symbol;

/**
 * Typed dependency-injection key.
 *
 * At runtime it is a plain `symbol`; the phantom `serviceType` field only exists
 * for the compiler, so `resolve(token)` and `useService(token)` infer `T`.
 */
export type Token<T> = symbol & {readonly [serviceType]?: T};

/** Creates a unique token. `name` shows up in error messages. */
export function createToken<T>(name: string): Token<T> {
  return Symbol(name) as Token<T>;
}

export function tokenName(token: Token<unknown>): string {
  return token.description ?? "anonymous";
}
