import {describe, expect, it} from "vitest";

import {isDynamicPath, joinPath, matchPattern, normalizePath, pathnameOf} from "./paths.js";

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
});
