import {createMemoryRouter, data, type MiddlewareFunction} from "react-router";
import {describe, expect, it, vi} from "vitest";

import {testPermission} from "@zovuh/react-core/testing";

import {buildRouteObjects} from "./buildRouteObjects.js";
import {defineLayout} from "./LayoutDefinition.js";
import type {RouteDefinition} from "./RouteDefinition.js";
import type {RouteModule} from "./RouteModule.js";

const Noop = () => null;
const layout = defineLayout({key: "app", lazy: async () => ({Component: Noop})});

function build(routes: readonly RouteDefinition[], allow: boolean, path: string) {
  const guard = vi.fn((): MiddlewareFunction => async () => {
    if (!allow) {
      throw data(null, {status: 403});
    }
  });
  const objects = buildRouteObjects(routes, {HydrateFallback: Noop, ErrorBoundary: Noop, guard});
  return {router: createMemoryRouter(objects, {initialEntries: [path]}), guard};
}

describe("buildRouteObjects: guarded page inside a layout", () => {
  it("still runs the loader exported by the page module, after the guard grants access", async () => {
    const pageLoader = vi.fn(() => "page-data");
    const lazy = async (): Promise<RouteModule> => ({Component: Noop, loader: pageLoader});
    const {router} = build([{path: "/p", layout, access: {permission: testPermission("x")}, lazy}], true, "/p");

    await vi.waitFor(() => expect(router.state.initialized).toBe(true));
    expect(pageLoader).toHaveBeenCalledTimes(1);
    expect(Object.values(router.state.loaderData)).toContain("page-data");
    router.dispose();
  });

  it("does not run the page loader when the guard denies access, and keeps the error at the page", async () => {
    const pageLoader = vi.fn(() => "page-data");
    const lazy = async (): Promise<RouteModule> => ({Component: Noop, loader: pageLoader});
    const {router} = build([{path: "/p", layout, access: {permission: testPermission("x")}, lazy}], false, "/p");

    await vi.waitFor(() => expect(router.state.initialized).toBe(true));
    expect(pageLoader).not.toHaveBeenCalled();
    expect(Object.values(router.state.errors ?? {})).toMatchObject([{status: 403}]);
    // The 403 belongs to the page route, not to the layout that wraps it.
    expect(Object.keys(router.state.errors ?? {})).not.toContain("layout:app");
    router.dispose();
  });

  it("keeps working for unguarded pages that export a loader", async () => {
    const pageLoader = vi.fn(() => "open-data");
    const lazy = async (): Promise<RouteModule> => ({Component: Noop, loader: pageLoader});
    const {router} = build([{path: "/p", layout, lazy}], true, "/p");

    await vi.waitFor(() => expect(router.state.initialized).toBe(true));
    expect(Object.values(router.state.loaderData)).toContain("open-data");
    router.dispose();
  });

  it("retries the page chunk after a failed import", async () => {
    let attempts = 0;
    const lazy = async (): Promise<RouteModule> => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("Failed to fetch dynamically imported module");
      }
      return {Component: Noop, loader: () => "ok"};
    };
    const {router} = build([{path: "/p", layout, access: {permission: testPermission("x")}, lazy}], true, "/p");

    await vi.waitFor(() => expect(router.state.initialized).toBe(true));
    expect(router.state.errors).not.toBeNull();

    await router.navigate("/p?retry=1");
    await vi.waitFor(() => expect(attempts).toBeGreaterThan(1));
    router.dispose();
  });
});
