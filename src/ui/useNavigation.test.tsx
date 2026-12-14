import {act, useState} from "react";
import {createRoot} from "react-dom/client";
import {afterEach, describe, expect, it} from "vitest";

import type {AccessPolicy} from "@zovuh/react-core/access";
import {AccessPolicyToken, accessGranted} from "@zovuh/react-core/access";
import {ServiceContainer} from "@zovuh/react-core/di";
import {
  type NavigationBadge,
  NavigationBadgeSourceToken,
  type NavigationItem,
  NavigationRegistry,
  NavigationToken,
} from "@zovuh/react-core/navigation";

import {ServiceContext} from "./ServiceContext.js";
import {useNavigation, useNavigationBadge} from "./useNavigation.js";

(globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean}).IS_REACT_ACT_ENVIRONMENT = true;

class Policy implements AccessPolicy {
  kind: "admin" | null = "admin";
  version = 0;
  private readonly listeners = new Set<() => void>();
  async authorize() {
    return {type: "granted"} as const;
  }
  can(requirement: Parameters<AccessPolicy["can"]>[0]) {
    return accessGranted(requirement, {kind: this.kind ?? undefined}, (actual, required) => actual === required);
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  snapshot() {
    return this.version;
  }
  change(kind: "admin" | null) {
    this.kind = kind;
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }
}

const items: NavigationItem[] = [
  {id: "home", label: "core:loading", to: "/", slots: ["sidebar"]},
  {
    id: "settings",
    label: "core:loading",
    to: "/s",
    slots: ["sidebar"],
    children: [{id: "keys", label: "core:loading", to: "/s/k", slots: [], access: {kind: "admin"}}],
  },
];

const roots: {unmount: () => void; element: HTMLElement}[] = [];
afterEach(() => {
  roots.splice(0).forEach(({unmount, element}) => {
    act(() => unmount());
    element.remove();
  });
});

function setup(policy: Policy) {
  const registry = new NavigationRegistry();
  items.forEach((item) => registry.add(item, "shell"));
  const services = new ServiceContainer().value(NavigationToken, registry).value(AccessPolicyToken, policy);

  const seen: (readonly NavigationItem[])[] = [];
  let rerender!: () => void;
  function Probe() {
    const [, setTick] = useState(0);
    rerender = () => setTick((tick) => tick + 1);
    seen.push(useNavigation("sidebar"));
    return null;
  }

  const element = document.createElement("div");
  const root = createRoot(element);
  roots.push({unmount: () => root.unmount(), element});
  act(() => root.render(<ServiceContext.Provider value={services}><Probe /></ServiceContext.Provider>));
  return {seen, rerender: () => act(() => rerender())};
}

describe("useNavigation", () => {
  it("returns the same array while nothing relevant changed", () => {
    const {seen, rerender} = setup(new Policy());

    rerender();
    rerender();

    expect(seen.length).toBeGreaterThanOrEqual(3);
    expect(new Set(seen).size).toBe(1);
  });

  it("returns a new array when the policy snapshot changes", () => {
    const policy = new Policy();
    const {seen} = setup(policy);
    const before = seen.at(-1);

    act(() => policy.change(null));

    const after = seen.at(-1);
    expect(after).not.toBe(before);
    expect(before?.find((item) => item.id === "settings")?.children).toHaveLength(1);
    expect(after?.map((item) => item.id)).toEqual(["home"]); // section with no visible child is dropped
  });
});

class ClassBadges {
  version = 0;
  private readonly listeners = new Set<() => void>();
  private readonly values = new Map<string, NavigationBadge>();

  get(itemId: string): NavigationBadge | undefined {
    return this.values.get(itemId);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): number {
    return this.version;
  }

  set(itemId: string, badge: NavigationBadge): void {
    this.values.set(itemId, badge);
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }
}

describe("useNavigationBadge", () => {
  it("reads a class source (methods use this) and updates when it notifies", () => {
    const badges = new ClassBadges();
    badges.set("home", {kind: "count", count: 1});
    const services = new ServiceContainer().value(NavigationBadgeSourceToken, badges);
    const seen: (NavigationBadge | undefined)[] = [];

    function Probe() {
      seen.push(useNavigationBadge("home"));
      return null;
    }

    const element = document.createElement("div");
    const root = createRoot(element);
    roots.push({unmount: () => root.unmount(), element});
    act(() => {
      root.render(
        <ServiceContext.Provider value={services}>
          <Probe />
        </ServiceContext.Provider>,
      );
    });

    expect(seen.at(-1)).toEqual({kind: "count", count: 1});

    act(() => badges.set("home", {kind: "count", count: 4}));

    expect(seen.at(-1)).toEqual({kind: "count", count: 4});
  });
});
