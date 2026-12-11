import {describe, expect, it} from "vitest";

import {isChunkLoadError} from "./isChunkLoadError.js";

describe("isChunkLoadError", () => {
  it.each([
    ["Chrome / Vite", new TypeError("Failed to fetch dynamically imported module: https://x/assets/a.js")],
    ["Firefox", new TypeError("error loading dynamically imported module: https://x/a.js")],
    ["Safari", new TypeError("Importing a module script failed.")],
    ["webpack", new Error("Loading chunk 123 failed.\n(error: https://x/123.js)")],
    ["webpack css", new Error("Loading CSS chunk vendors-node_modules failed.")],
  ])("recognizes %s", (_name, error) => {
    expect(isChunkLoadError(error)).toBe(true);
  });

  it("recognizes webpack's error name whatever the message says", () => {
    const error = new Error("boom");
    error.name = "ChunkLoadError";

    expect(isChunkLoadError(error)).toBe(true);
  });

  it.each([
    ["an ordinary error", new Error("Cannot read properties of undefined")],
    ["a string", "Loading chunk 1 failed"],
    ["undefined", undefined],
  ])("ignores %s", (_name, error) => {
    expect(isChunkLoadError(error)).toBe(false);
  });
});
