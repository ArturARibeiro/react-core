import {describe, expect, it} from "vitest";

import {createToken} from "@zovuh/react-core/di";
import {defineModule, definePlatform} from "@zovuh/react-core/module";
import {NavigationToken} from "@zovuh/react-core/navigation";
import {createTestApplication} from "@zovuh/react-core/testing";

describe("module gating", () => {
  it("skips services, routes, navigation, boot and dispose when the gate is off", async () => {
    const order: string[] = [];
    const news = defineModule({
      id: "news",
      enabled: false,
      boot: () => {
        order.push("boot");
      },
      dispose: () => {
        order.push("dispose");
      },
      routes: [{path: "/news", lazy: async () => ({Component: () => null})}],
      navigation: [{id: "news", label: "core:loading", to: "/news", slots: ["sidebar"]}],
      translations: {en: async () => ({default: {title: "News"}})},
    });

    const app = await createTestApplication({modules: [news], debug: true});

    expect(order).toEqual([]);
    expect(app.inspect().modules).toEqual([{id: "news", dependsOn: [], enabled: false, lazy: false, loaded: false}]);
    expect(app.inspect().routes.some((route) => route.path === "/news")).toBe(false);
    expect(app.inspect().boot.some((timing) => timing.owner === "news")).toBe(false);
    expect(app.services.resolve(NavigationToken).items("sidebar")).toEqual([]);

    await app.dispose();
    expect(order).toEqual([]);
  });

  it("reads platform services when the gate is a function", async () => {
    const order: string[] = [];
    const Flag = createToken<boolean>("NewsFlag");
    const news = defineModule({
      id: "news",
      enabled: (services) => services.resolve(Flag),
      boot: () => {
        order.push("news");
      },
    });

    const app = await createTestApplication({
      platform: definePlatform({
        id: "browser",
        services: (services) => {
          services.value(Flag, true);
        },
      }),
      modules: [news],
    });

    expect(order).toEqual(["news"]);
    expect(app.inspect().modules).toEqual([{id: "news", dependsOn: [], enabled: true, lazy: false, loaded: true}]);
    await app.dispose();
  });

  it("rejects an enabled module that depends on a disabled one", async () => {
    const base = defineModule({id: "base", enabled: false});
    const child = defineModule({id: "child", dependsOn: [base]});

    await expect(createTestApplication({modules: [child, base]})).rejects.toMatchObject({
      code: "module_dependency_disabled",
    });
  });

  it("allows a disabled module to depend on another disabled module", async () => {
    const base = defineModule({id: "base", enabled: false});
    const child = defineModule({id: "child", dependsOn: [base], enabled: false});

    const app = await createTestApplication({modules: [child, base]});

    expect(app.inspect().modules).toEqual([
      {id: "base", dependsOn: [], enabled: false, lazy: false, loaded: false},
      {id: "child", dependsOn: ["base"], enabled: false, lazy: false, loaded: false},
    ]);
    await app.dispose();
  });

  it("wraps a throwing gate with the module id", async () => {
    const cause = new Error("nope");
    const news = defineModule({
      id: "news",
      enabled: () => {
        throw cause;
      },
    });

    await expect(createTestApplication({modules: [news]})).rejects.toMatchObject({
      code: "module_gate_failed",
      cause,
    });
  });
});
