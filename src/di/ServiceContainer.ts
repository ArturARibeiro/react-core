import {AppError} from "@zovuh/react-core/error";

import type {ServiceFactory, ServiceRegistry, SingletonOptions} from "./ServiceRegistry.js";
import type {ServiceResolver} from "./ServiceResolver.js";
import {type Token, tokenName} from "./Token.js";

type Registration<T> =
  | {readonly kind: "value"; readonly value: T}
  | {
      readonly kind: "singleton";
      readonly factory: ServiceFactory<T>;
      readonly dispose?: (instance: T) => void | Promise<void>;
      created: boolean;
      instance?: T;
    }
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
  /** Cleanups of the singletons built so far, in creation order. */
  private readonly disposers: {readonly name: string; readonly run: () => void | Promise<void>}[] = [];
  private sealed = false;

  singleton<T>(token: Token<T>, factory: ServiceFactory<T>, options: SingletonOptions<T> = {}): this {
    this.assertCanRegister(token);
    this.registrations.set(token, {
      kind: "singleton",
      factory,
      // The map stores registrations as `Registration<unknown>`; each token keeps its own `T`.
      dispose: options.dispose as ((instance: unknown) => void | Promise<void>) | undefined,
      created: false,
    });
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

  overrideSingleton<T>(token: Token<T>, factory: ServiceFactory<T>, options: SingletonOptions<T> = {}): this {
    this.assertNotSealed();
    this.registrations.set(token, {
      kind: "singleton",
      factory,
      dispose: options.dispose as ((instance: unknown) => void | Promise<void>) | undefined,
      created: false,
    });
    return this;
  }

  overrideValue<T>(token: Token<T>, value: T): this {
    this.assertNotSealed();
    this.registrations.set(token, {kind: "value", value});
    return this;
  }

  /**
   * Temporarily allows new registrations after `seal()` (lazy module load). Still forbids
   * overwriting an existing token — use `override*` before seal for that.
   */
  runRegistration(register: (services: ServiceRegistry) => void): void {
    const wasSealed = this.sealed;
    this.sealed = false;
    try {
      register(this);
    } finally {
      this.sealed = wasSealed;
    }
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
        const {dispose} = registration;
        if (dispose) {
          this.disposers.push({name: tokenName(token), run: () => dispose(instance)});
        }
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

  /**
   * Disposes the singletons that were built and asked for it, newest first, then clears the
   * container. A failing cleanup does not stop the others; failures are reported together.
   */
  async dispose(): Promise<void> {
    const pending = this.disposers.splice(0).reverse();
    this.registrations.clear();

    const failures: AppError[] = [];
    for (const {name, run} of pending) {
      try {
        await run();
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        failures.push(new AppError("service_dispose_failed", `"${name}" failed to dispose: ${detail}`, {cause}));
      }
    }

    if (failures.length === 1) {
      throw failures[0];
    }
    if (failures.length > 1) {
      throw new AppError("service_dispose_failed", failures.map((failure) => failure.message).join(" "), {
        cause: failures[0],
      });
    }
  }

  private assertCanRegister(token: Token<unknown>): void {
    this.assertWritable(token);
    if (this.has(token)) {
      throw new AppError("service_duplicated", `Service "${tokenName(token)}" is already registered.`);
    }
  }

  private assertNotSealed(): void {
    if (this.sealed) {
      throw new AppError(
        "container_sealed",
        "Cannot change registrations: services can only be registered during the register phase.",
      );
    }
  }

  private assertWritable(token: Token<unknown>): void {
    if (this.sealed) {
      throw new AppError(
        "container_sealed",
        `Cannot register "${tokenName(token)}": services can only be registered during the register phase.`,
      );
    }
  }
}
