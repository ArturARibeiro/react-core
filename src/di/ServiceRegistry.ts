import type {ServiceResolver} from "./ServiceResolver.js";
import type {Token} from "./Token.js";

/**
 * Builds a service. Dependencies are resolved lazily inside the factory, so the
 * order in which modules register services does not matter.
 */
export type ServiceFactory<T> = (services: ServiceResolver) => T;

/** Write side of the container: what platforms and modules use to bind ports to adapters. */
export interface ServiceRegistry {
  /** One instance, created on first resolve. */
  singleton<T>(token: Token<T>, factory: ServiceFactory<T>): this;
  /** A new instance on every resolve. */
  transient<T>(token: Token<T>, factory: ServiceFactory<T>): this;
  /** An already-built value. */
  value<T>(token: Token<T>, value: T): this;
}
