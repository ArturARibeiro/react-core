import {matchPath} from "react-router";
import {describe, expect, it} from "vitest";

import {createPatternMatcher, isDynamicPath, joinPath, matchPattern, normalizePath, pathnameOf, pathUnderPrefix, prefixesOverlap} from "./paths.js";

describe("paths", () => {
  it("normalizes blanks and trailing slashes", () => {
    expect(normalizePath(" /news/ ")).toBe("/news");
    expect(normalizePath("")).toBe("/");
    expect(normalizePath("///")).toBe("/");
  });

  it("joins with exactly one slash", () => {
    expect(joinPath("/admin/", "/news")).toBe("/admin/news");
    expect(joinPath("/", ":id")).toBe("/:id");
  });

  it("drops query and hash", () => {
    expect(pathnameOf("/news/42/?a=1#x")).toBe("/news/42");
    expect(pathnameOf("?a=1")).toBe("/");
  });

  it("recognizes dynamic patterns and matches concrete paths", () => {
    expect(isDynamicPath("/news/:id")).toBe(true);
    expect(isDynamicPath("/docs/*")).toBe(true);
    expect(isDynamicPath("/news")).toBe(false);
    expect(matchPattern(["/a/:id", "/b/:id"], "/b/9")).toBe("/b/:id");
    expect(matchPattern(["/a/:id"], "/a/9/extra")).toBeUndefined();
  });

  describe("createPatternMatcher", () => {
    const patterns = [
      "/:locale/home",
      "/news/:id",
      "/news/:id/edit",
      "/News/archive/:year",
      "/docs/*",
      "/*",
      "/users/:id?",
      "/",
    ];
    const linear = (pathname: string) => patterns.find((pattern) => matchPath({path: pattern, end: true}, pathname));
    const match = createPatternMatcher(patterns);

    it.each([
      "/",
      "/en/home",
      "/news/42",
      "/news/42/edit",
      "/NEWS/42",
      "/news/archive/2020",
      "/docs/a/b/c",
      "/users",
      "/users/7",
      "/users/7/extra",
      "/nothing/here",
    ])("agrees with a linear scan for %s", (pathname) => {
      expect(match(pathname)).toBe(linear(pathname));
    });

    it("lets the earliest pattern win across static and dynamic first segments", () => {
      expect(createPatternMatcher(["/:any/x", "/a/x"])("/a/x")).toBe("/:any/x");
      expect(createPatternMatcher(["/a/x", "/:any/x"])("/a/x")).toBe("/a/x");
    });

    it("does not compile every pattern for one lookup", () => {
      const many = Array.from({length: 2000}, (_, i) => `/m${i}/r/:id`);
      const lookup = createPatternMatcher(many);
      const started = performance.now();
      for (let i = 0; i < 2000; i++) {
        lookup(`/m${i}/r/1`);
      }
      // A linear scan does ~2M matchPath calls here (seconds); the index does 2000.
      expect(performance.now() - started).toBeLessThan(500);
    });
  });

  it("matches paths under a prefix and detects overlapping prefixes", () => {
    expect(pathUnderPrefix("/news/1", "/news")).toBe(true);
    expect(pathUnderPrefix("/news", "/news")).toBe(true);
    expect(pathUnderPrefix("/newsletter", "/news")).toBe(false);
    expect(prefixesOverlap("/news", "/news/a")).toBe(true);
    expect(prefixesOverlap("/a", "/b")).toBe(false);
  });
});
