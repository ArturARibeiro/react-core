import {describe, expect, it, vi} from "vitest";

import {testPermission} from "@zovuh/react-core/testing";

import {buildRouteObjects} from "./buildRouteObjects.js";
import {defineLayout} from "./LayoutDefinition.js";
import type {RouteModule} from "./RouteModule.js";
import {RouteRegistry} from "./RouteRegistry.js";

const page = (): Promise<RouteModule> => Promise.resolve({Component: () => null});
const Layout = defineLayout({key: "app", lazy: page});
const Fallback = () => null;
const options = {HydrateFallback: Fallback, ErrorBoundary: Fallback, guard: () => () => undefined};

describe("RouteRegistry", () => {
  it("rejects the same path from two modules, ignoring trailing slashes", () => {
    const registry = new RouteRegistry();
    registry.add({path: "/news", lazy: page}, "news");

    expect(() => registry.add({path: "/news/", lazy: page}, "demo")).toThrow(
      expect.objectContaining({code: "route_duplicated", message: expect.stringContaining('"news" and "demo"')}),
    );
  });

  it("checks nested paths against every module, and leaves the registry untouched on failure", () => {
    const registry = new RouteRegistry();
    registry.add(
      {
        path: "/admin/news",
        lazy: page,
        children: [
          {index: true, lazy: page},
          {path: ":id", lazy: page},
        ],
      },
      "news",
    );

    expect(() => registry.add({path: "/admin/news/:id", lazy: page}, "other")).toThrow(
      expect.objectContaining({code: "route_duplicated"}),
    );
    expect(() =>
      registry.add(
        {
          path: "/admin/x",
          lazy: page,
          children: [
            {path: "a", lazy: page},
            {path: "a/", lazy: page},
          ],
        },
        "x",
      ),
    ).toThrow(expect.objectContaining({code: "route_duplicated"}));
    expect(registry.routes()).toHaveLength(1);
  });

  it("rejects two different layouts sharing a key", () => {
    const registry = new RouteRegistry();
    registry.add({path: "/a", layout: Layout, lazy: page}, "m");

    expect(() => registry.add({path: "/b", layout: defineLayout({key: "app", lazy: page}), lazy: page}, "m")).toThrow(
      expect.objectContaining({code: "layout_key_conflict"}),
    );
  });

  it("prefetches every chunk of a nested page once", () => {
    const parent = vi.fn(page);
    const child = vi.fn(page);
    const registry = new RouteRegistry();
    registry.add({path: "/admin/news", lazy: parent, children: [{path: ":id", lazy: child}]}, "news");

    registry.prefetch("/admin/news/:id");
    registry.prefetch("/admin/news/:id");
    registry.prefetch("/unknown");

    expect(parent).toHaveBeenCalledTimes(1);
    expect(child).toHaveBeenCalledTimes(1);
  });
});

describe("buildRouteObjects", () => {
  it("nests pages under one route per layout and keeps the others at the root", () => {
    const routes = [
      {path: "/", layout: Layout, lazy: page},
      {path: "/login", lazy: page},
      {path: "/news", layout: Layout, lazy: page},
    ];

    const tree = buildRouteObjects(routes, options);

    expect(tree.map((route) => route.id ?? route.path)).toEqual(["layout:app", "/login", "not-found"]);
    expect(tree[0]?.children?.map((child) => child.path)).toEqual(["/", "/news"]);
    expect(tree[1]).toMatchObject({path: "/login", ErrorBoundary: Fallback});
  });

  it("guards wherever access is declared (a layout's page in its loader), and builds nested children", () => {
    const guard = vi.fn((_requirement: unknown) => () => undefined);
    const Admin = defineLayout({key: "admin", access: {kind: "admin"}, lazy: page});

    const [layout] = buildRouteObjects(
      [
        {
          path: "/admin/news",
          layout: Admin,
          access: {permission: testPermission("admin.news.view")},
          lazy: page,
          children: [
            {index: true, lazy: page},
            {path: ":id", access: {permission: testPermission("admin.news.manage")}, lazy: page},
          ],
        },
      ],
      {...options, guard},
    );

    const requirements = guard.mock.calls.map(([requirement]) => requirement);
    expect(requirements).toHaveLength(3);
    expect(requirements).toEqual(
      expect.arrayContaining([
        {kind: "admin"},
        {permission: testPermission("admin.news.view")},
        {permission: testPermission("admin.news.manage")},
      ]),
    );
    expect(layout?.middleware).toHaveLength(1);
    const news = layout?.children?.[0];
    // The page's 403 stays inside the layout: guarded by its loader, with its own boundary.
    expect(news?.middleware).toBeUndefined();
    expect(news?.loader).toBeTypeOf("function");
    expect(news?.ErrorBoundary).toBe(Fallback);
    expect(news?.children?.map((child) => child.index ?? child.path)).toEqual([true, ":id"]);
    expect(news?.children?.[0]?.middleware).toBeUndefined();
  });
});
