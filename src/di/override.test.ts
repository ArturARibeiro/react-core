import {describe, expect, it} from "vitest";

import {createToken} from "./Token.js";
import {ServiceContainer} from "./ServiceContainer.js";

describe("ServiceContainer.override*", () => {
  it("replaces a registration before seal", () => {
    const Token = createToken<string>("T");
    const services = new ServiceContainer().value(Token, "a").overrideValue(Token, "b");

    expect(services.resolve(Token)).toBe("b");
  });

  it("registers through override when the token was missing", () => {
    const Token = createToken<number>("N");
    const services = new ServiceContainer().overrideSingleton(Token, () => 7);

    expect(services.resolve(Token)).toBe(7);
  });

  it("refuses override after seal", () => {
    const Token = createToken<string>("T");
    const services = new ServiceContainer().value(Token, "a");
    services.seal();

    expect(() => services.overrideValue(Token, "b")).toThrow(expect.objectContaining({code: "container_sealed"}));
  });
});
