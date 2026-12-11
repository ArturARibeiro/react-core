import {describe, expect, it} from "vitest";

import {ServiceContainer} from "./ServiceContainer.js";
import {createToken} from "./Token.js";

const NumberToken = createToken<number>("Number");
const TextToken = createToken<string>("Text");

describe("ServiceContainer", () => {
  it("resolves values and singleton factories lazily", () => {
    const services = new ServiceContainer();
    let calls = 0;

    services
      .singleton(TextToken, (c) => {
        calls++;
        return `n=${c.resolve(NumberToken)}`;
      })
      .value(NumberToken, 42);

    expect(calls).toBe(0);
    expect(services.resolve(TextToken)).toBe("n=42");
    expect(services.resolve(TextToken)).toBe("n=42");
    expect(calls).toBe(1);
  });

  it("builds a singleton once even when its factory returns undefined", () => {
    const MaybeToken = createToken<string | undefined>("Maybe");
    let calls = 0;
    const services = new ServiceContainer().singleton(MaybeToken, () => {
      calls++;
      return undefined;
    });

    expect(services.resolve(MaybeToken)).toBeUndefined();
    expect(services.resolve(MaybeToken)).toBeUndefined();
    expect(calls).toBe(1);
  });

  it("still reports a cycle that goes through a singleton being built", () => {
    const A = createToken<number>("A");
    const B = createToken<number>("B");
    const services = new ServiceContainer()
      .singleton(A, (c) => c.resolve(B))
      .singleton(B, (c) => c.resolve(A));

    expect(() => services.resolve(A)).toThrow(expect.objectContaining({code: "service_cycle"}));
  });

  it("creates a new instance per resolve for transient services", () => {
    const ObjectToken = createToken<object>("Object");
    const services = new ServiceContainer().transient(ObjectToken, () => ({}));

    expect(services.resolve(ObjectToken)).not.toBe(services.resolve(ObjectToken));
  });

  it("isolates containers from each other", () => {
    new ServiceContainer().value(NumberToken, 1);
    expect(new ServiceContainer().has(NumberToken)).toBe(false);
  });

  it("reports missing services with the token name", () => {
    expect(() => new ServiceContainer().resolve(NumberToken)).toThrow(
      expect.objectContaining({code: "service_missing", message: expect.stringContaining("Number")}),
    );
  });

  it("rejects duplicated registrations", () => {
    const services = new ServiceContainer().value(NumberToken, 1);
    expect(() => services.value(NumberToken, 2)).toThrow(expect.objectContaining({code: "service_duplicated"}));
  });

  it("rejects registrations after seal()", () => {
    const services = new ServiceContainer();
    services.seal();
    expect(() => services.value(NumberToken, 1)).toThrow(expect.objectContaining({code: "container_sealed"}));
  });

  it("reports factory cycles with the full path", () => {
    const A = createToken<string>("A");
    const B = createToken<string>("B");
    const services = new ServiceContainer().singleton(A, (c) => c.resolve(B)).singleton(B, (c) => c.resolve(A));

    expect(() => services.resolve(A)).toThrow(
      expect.objectContaining({code: "service_cycle", message: expect.stringContaining("A → B → A")}),
    );
  });
});
