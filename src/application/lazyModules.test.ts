import {describe, expect, it, vi} from "vitest";

import {createToken} from "@zovuh/react-core/di";
import {defineLazyModule, defineModule} from "@zovuh/react-core/module";
import {RoutePrefetcherToken} from "@zovuh/react-core/routing";
import {createTestApplication} from "@zovuh/react-core/testing";

describe("lazy modules", () => {
  it("does not call load when the gate is off", async () => {
    const load = vi.fn(async () => defineModule({id: "news", routes: [{path: "/news", lazy: async () => ({Component: () => null})}]}));
    const news = defineLazyModule({
      id: "news",
      enabled: false,
      routePrefixes: ["/news"],
      load,
    });

    const app = await createTestApplication({modules: [news]});

    expect(load).not.toHaveBeenCalled();
    expect(app.inspect().modules).toEqual([
      expect.objectContaining({id: "news", enabled: false, lazy: true, loaded: false}),
    ]);
    await app.dispose();
  });

  it("prefetch of a closed prefix loads the module and then its page chunk", async () => {
    const chunk = vi.fn(async () => ({Component: () => null}));
    const load = vi.fn(async () =>
      defineModule({
        id: "news",
        routes: [{path: "/news", lazy: chunk}],
      }),
    );
    const news = defineLazyModule({id: "news", routePrefixes: ["/news"], load});
    const app = await createTestApplication({modules: [news], initialEntries: ["/"]});

    app.services.resolve(RoutePrefetcherToken).prefetch("/news");

    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(app.inspect().routes.some((route) => route.path === "/news" && route.owner === "news")).toBe(true),
    );
    await vi.waitFor(() => expect(chunk).toHaveBeenCalledTimes(1));
    await app.dispose();
  });

  it("loads on loadModule and patches routes for navigation", async () => {
    const load = vi.fn(async () =>
      defineModule({
        id: "news",
        routes: [{path: "/news", lazy: async () => ({Component: () => null})}],
        boot: vi.fn(),
      }),
    );
    const news = defineLazyModule({
      id: "news",
      routePrefixes: ["/news"],
      navigation: [{id: "news", label: "core:loading", to: "/news", slots: ["sidebar"]}],
      load,
    });

    const app = await createTestApplication({modules: [news], initialEntries: ["/"]});
    expect(load).not.toHaveBeenCalled();
    expect(app.inspect().modules[0]).toMatchObject({lazy: true, loaded: false});

    await app.loadModule("news");

    expect(load).toHaveBeenCalledTimes(1);
    expect(app.inspect().modules[0]).toMatchObject({loaded: true});
    expect(app.inspect().routes.some((route) => route.path === "/news" && route.owner === "news")).toBe(true);

    await app.router.navigate("/news");
    expect(app.router.state.location.pathname).toBe("/news");
    await app.dispose();
  });

  it("loads automatically when the initial entry is under a prefix", async () => {
    const load = vi.fn(async () =>
      defineModule({
        id: "news",
        routes: [{path: "/news", lazy: async () => ({Component: () => null})}],
      }),
    );
    const news = defineLazyModule({id: "news", routePrefixes: ["/news"], load});

    const app = await createTestApplication({modules: [news], initialEntries: ["/news"]});

    expect(load).toHaveBeenCalledTimes(1);
    expect(app.inspect().modules[0]).toMatchObject({loaded: true});
    await app.dispose();
  });

  it("loads lazy dependencies before the requested module", async () => {
    const order: string[] = [];
    const base = defineLazyModule({
      id: "base",
      routePrefixes: ["/base"],
      load: async () => {
        order.push("base");
        return defineModule({id: "base", routes: [{path: "/base", lazy: async () => ({Component: () => null})}]});
      },
    });
    const feature = defineLazyModule({
      id: "feature",
      dependsOn: [base],
      routePrefixes: ["/feature"],
      load: async () => {
        order.push("feature");
        return defineModule({
          id: "feature",
          dependsOn: [base],
          routes: [{path: "/feature", lazy: async () => ({Component: () => null})}],
        });
      },
    });

    const app = await createTestApplication({modules: [feature, base]});
    await app.loadModule("feature");

    expect(order).toEqual(["base", "feature"]);
    await app.dispose();
  });

  it("rejects overlapping routePrefixes", async () => {
    const a = defineLazyModule({
      id: "a",
      routePrefixes: ["/news"],
      load: async () => defineModule({id: "a"}),
    });
    const b = defineLazyModule({
      id: "b",
      routePrefixes: ["/news/special"],
      load: async () => defineModule({id: "b"}),
    });

    await expect(createTestApplication({modules: [a, b]})).rejects.toMatchObject({code: "module_prefix_overlap"});
  });

  it("rejects routes outside the declared prefixes", async () => {
    const news = defineLazyModule({
      id: "news",
      routePrefixes: ["/news"],
      load: async () =>
        defineModule({
          id: "news",
          routes: [{path: "/other", lazy: async () => ({Component: () => null})}],
        }),
    });

    const app = await createTestApplication({modules: [news]});
    await expect(app.loadModule("news")).rejects.toMatchObject({code: "module_prefix_mismatch"});
    await app.dispose();
  });

  it("disposes a late-loaded module", async () => {
    const dispose = vi.fn();
    const news = defineLazyModule({
      id: "news",
      routePrefixes: ["/news"],
      load: async () =>
        defineModule({
          id: "news",
          routes: [{path: "/news", lazy: async () => ({Component: () => null})}],
          dispose,
        }),
    });

    const app = await createTestApplication({modules: [news]});
    await app.loadModule("news");
    await app.dispose();

    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("registers services from a lazy module after seal via runRegistration", async () => {
    const Token = createToken<string>("LazySvc");
    const news = defineLazyModule({
      id: "news",
      routePrefixes: ["/news"],
      load: async () =>
        defineModule({
          id: "news",
          services: (services) => {
            services.value(Token, "ok");
          },
          routes: [{path: "/news", lazy: async () => ({Component: () => null})}],
        }),
    });

    const app = await createTestApplication({modules: [news]});
    expect(() => app.services.resolve(Token)).toThrow(expect.objectContaining({code: "service_missing"}));
    await app.loadModule("news");
    expect(app.services.resolve(Token)).toBe("ok");
    await app.dispose();
  });
});
