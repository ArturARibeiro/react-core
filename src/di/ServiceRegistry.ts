import type {ServiceResolver} from "./ServiceResolver.js";
import type {Token} from "./Token.js";

/**
 * Builds a service. Dependencies are resolved lazily inside the factory, so the
 * order in which modules register services does not matter.
 */
export type ServiceFactory<T> = (services: ServiceResolver) => T;

export type SingletonOptions<T> = {
  /** Releases what the instance holds (connections, timers, listeners). */
  readonly dispose?: (instance: T) => void | Promise<void>;
};

/** Write side of the container: what platforms and modules use to bind ports to adapters. */
export interface ServiceRegistry {
  /**
   * One instance, created on first resolve. `options.dispose` runs when the application is
   * disposed, for instances that were actually created, newest first.
   */
  singleton<T>(token: Token<T>, factory: ServiceFactory<T>, options?: SingletonOptions<T>): this;
  /** A new instance on every resolve. */
  transient<T>(token: Token<T>, factory: ServiceFactory<T>): this;
  /** An already-built value. */
  value<T>(token: Token<T>, value: T): this;
  /**
   * Replaces a registration that already exists (or registers it). Only allowed before
   * `seal()` — use in tests or a platform that swaps fakes without redefining every module.
   */
  overrideSingleton<T>(token: Token<T>, factory: ServiceFactory<T>, options?: SingletonOptions<T>): this;
  /** Like `value`, but replaces an existing registration. Only before `seal()`. */
  overrideValue<T>(token: Token<T>, value: T): this;
}
