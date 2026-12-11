import {AppError} from "@zovuh/react-core/error";

import type {ServiceFactory, ServiceRegistry} from "./ServiceRegistry.js";
import type {ServiceResolver} from "./ServiceResolver.js";
import {type Token, tokenName} from "./Token.js";

type Registration<T> =
  | {readonly kind: "value"; readonly value: T}
  | {readonly kind: "singleton"; readonly factory: ServiceFactory<T>; created: boolean; instance?: T}
  | {readonly kind: "transient"; readonly factory: ServiceFactory<T>};

/**
 * In-process DI container.
 *
 * - Each instance is isolated (no global state shared between applications or tests).
 * - Registering the same token twice is an error: overrides must be explicit.
 * - After `seal()` the container is read-only.
 * - Factory cycles are reported with the full path instead of a stack overflow.
 */
export class ServiceContainer implements ServiceRegistry, ServiceResolver {
  private readonly registrations = new Map<Token<unknown>, Registration<unknown>>();
  private readonly resolving: Token<unknown>[] = [];
  private sealed = false;

  singleton<T>(token: Token<T>, factory: ServiceFactory<T>): this {
    this.assertCanRegister(token);
    this.registrations.set(token, {kind: "singleton", factory, created: false});
    return this;
  }

  transient<T>(token: Token<T>, factory: ServiceFactory<T>): this {
    this.assertCanRegister(token);
    this.registrations.set(token, {kind: "transient", factory});
    return this;
  }

  value<T>(token: Token<T>, value: T): this {
    this.assertCanRegister(token);
    this.registrations.set(token, {kind: "value", value});
    return this;
  }

  resolve<T>(token: Token<T>): T {
    const registration = this.registrations.get(token) as Registration<T> | undefined;
    if (!registration) {
      throw new AppError("service_missing", `No service registered for token "${tokenName(token)}".`);
    }

    // Hot path (guards, hooks): nothing to build, so no cycle bookkeeping either.
    if (registration.kind === "value") {
      return registration.value;
    }
    if (registration.kind === "singleton" && registration.created) {
      return registration.instance as T;
    }

    if (this.resolving.includes(token)) {
      const path = [...this.resolving, token].map(tokenName).join(" → ");
      throw new AppError("service_cycle", `Circular service dependency: ${path}.`);
    }

    this.resolving.push(token);
    try {
      const instance = registration.factory(this);
      if (registration.kind === "singleton") {
        registration.instance = instance;
        registration.created = true;
      }
      return instance;
    } finally {
      this.resolving.pop();
    }
  }

  has(token: Token<unknown>): boolean {
    return this.registrations.has(token);
  }

  /** Token names currently registered (for diagnostics). */
  tokenNames(): readonly string[] {
    return Array.from(this.registrations.keys(), tokenName).sort();
  }

  /** Blocks further registrations. Called by the builder once registration ends. */
  seal(): void {
    this.sealed = true;
  }

  async dispose(): Promise<void> {
    this.registrations.clear();
  }

  private assertCanRegister(token: Token<unknown>): void {
    if (this.sealed) {
      throw new AppError(
        "container_sealed",
        `Cannot register "${tokenName(token)}": services can only be registered during the register phase.`,
      );
    }
    if (this.has(token)) {
      throw new AppError("service_duplicated", `Service "${tokenName(token)}" is already registered.`);
    }
  }
}
