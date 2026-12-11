import {describe, expect, it} from "vitest";

import type {NavigationItem} from "./NavigationItem.js";
import {NavigationRegistry} from "./NavigationRegistry.js";

const item = (id: string, extra: Partial<NavigationItem> = {}): NavigationItem => ({
  id,
  label: "core:loading",
  to: `/${id}`,
  slots: ["sidebar"],
  ...extra,
});

describe("NavigationRegistry", () => {
  it("sorts root items and their children by order, with unordered ones last", () => {
    const registry = new NavigationRegistry();
    registry.add(item("b", {order: 2}), "m");
    registry.add(item("none"), "m");
    registry.add(
      item("a", {
        order: 1,
        children: [item("a3", {order: 3, slots: []}), item("a-none", {slots: []}), item("a1", {order: 1, slots: []})],
      }),
      "m",
    );

    const items = registry.items("sidebar");

    expect(items.map((entry) => entry.id)).toEqual(["a", "b", "none"]);
    expect(items[0]?.children?.map((child) => child.id)).toEqual(["a1", "a3", "a-none"]);
  });

  it("reuses the same item objects and the same array while nothing was added", () => {
    const registry = new NavigationRegistry();
    const leaf = item("leaf", {order: 1});
    registry.add(leaf, "m");

    expect(registry.items("sidebar")).toBe(registry.items("sidebar"));
    expect(registry.items("sidebar")[0]).toBe(leaf);
  });

  it("does not copy a section whose children are already in order", () => {
    const registry = new NavigationRegistry();
    const section = item("s", {children: [item("c1", {order: 1, slots: []}), item("c2", {order: 2, slots: []})]});
    registry.add(section, "m");

    expect(registry.items("sidebar")[0]).toBe(section);
  });
});
