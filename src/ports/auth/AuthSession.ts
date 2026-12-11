import {createToken} from "@zovuh/react-core/di";

/**
 * Identity of the signed-in principal. Hosts augment this interface with their
 * own claims (`kind`, `tenantId`, …).
 */
export interface SessionPrincipal {
  readonly id: string;
}

export type SessionState =
  | {readonly status: "unknown"}
  | {readonly status: "anonymous"}
  | {readonly status: "authenticated"; readonly principal: SessionPrincipal};

/**
 * Host apps augment this map to declare sign-in methods, e.g.:
 *
 * ```ts
 * declare module "@zovuh/react-core/auth/AuthSession" {
 *   interface SignInMethodMap {
 *     password: PasswordSignIn;
 *   }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- augmented by the host.
export interface SignInMethodMap {}

type MappedSignIn = SignInMethodMap[keyof SignInMethodMap];

/** A sign-in request. Without host augmentation, any `{method: string}` is accepted. */
export type SignInRequest = [MappedSignIn] extends [never] ? {readonly method: string} : MappedSignIn;

export type SignInMethod = SignInRequest extends {readonly method: infer M} ? M : string;

/**
 * Platform port for the user's session. Browser: a BFF holds the tokens behind
 * an httpOnly cookie. Native: tokens in secure storage. The host implements it.
 */
export interface AuthSession {
  readonly methods: readonly SignInMethod[];
  /** Current state; `unknown` until `restore()` resolves. */
  state(): SessionState;
  /** Loads the existing session. Concurrent calls share one load. */
  restore(): Promise<SessionState>;
  /** Rejects with a host-defined error (e.g. wrong credentials). */
  signIn(request: SignInRequest): Promise<SessionState>;
  signOut(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export const AuthSessionToken = createToken<AuthSession>("AuthSession");
