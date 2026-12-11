import {describe, expect, it, vi} from "vitest";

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

  describe("dispose", () => {
    it("disposes only the singletons that were built, newest first", async () => {
      const order: string[] = [];
      const A = createToken<string>("A");
      const B = createToken<string>("B");
      const Unused = createToken<string>("Unused");
      const services = new ServiceContainer()
        .singleton(A, () => "a", {dispose: (value) => void order.push(value)})
        .singleton(B, (c) => `b+${c.resolve(A)}`, {dispose: (value) => void order.push(value)})
        .singleton(Unused, () => "never", {dispose: (value) => void order.push(value)});

      services.resolve(B); // builds A first, then B

      await services.dispose();

      expect(order).toEqual(["b+a", "a"]);
      expect(() => services.resolve(A)).toThrow(expect.objectContaining({code: "service_missing"}));
    });

    it("runs every cleanup even if one fails, then reports it", async () => {
      const ran: string[] = [];
      const A = createToken<string>("A");
      const B = createToken<string>("B");
      const services = new ServiceContainer()
        .singleton(A, () => "a", {dispose: () => void ran.push("a")})
        .singleton(B, () => "b", {
          dispose: () => {
            throw new Error("socket stuck");
          },
        });
      services.resolve(A);
      services.resolve(B);

      await expect(services.dispose()).rejects.toMatchObject({
        code: "service_dispose_failed",
        message: expect.stringContaining('"B"'),
      });
      expect(ran).toEqual(["a"]);
    });

    it("disposes services when the application is disposed", async () => {
      const closed = vi.fn();
      const Socket = createToken<{close(): void}>("Socket");
      const services = new ServiceContainer().singleton(Socket, () => ({close: closed}), {
        dispose: (socket) => socket.close(),
      });
      services.resolve(Socket);

      await services.dispose();

      expect(closed).toHaveBeenCalledTimes(1);
    });
  });
});
