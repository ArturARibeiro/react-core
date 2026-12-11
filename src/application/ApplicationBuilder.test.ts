import {createMemoryRouter} from "react-router";
import {describe, expect, it} from "vitest";

import {createToken} from "@zovuh/react-core/di";
import {LocalizationToken} from "@zovuh/react-core/i18n";
import {defineModule, definePlatform} from "@zovuh/react-core/module";
import {NavigationToken} from "@zovuh/react-core/navigation";
import {defineLayout, type RouteModule} from "@zovuh/react-core/routing";

import {createApplication} from "./createApplication.js";

const page = (): Promise<RouteModule> => Promise.resolve({Component: () => null});
const Layout = defineLayout({key: "app", lazy: page});
const GreetingToken = createToken<string>("Greeting");
const NameToken = createToken<string>("Name");

const options = {
  i18n: {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]},
  createRouter: (routes: Parameters<typeof createMemoryRouter>[0]) => createMemoryRouter(routes),
};

const platform = definePlatform({
  id: "browser",
  services: (services) => services.value(NameToken, "browser"),
});

describe("ApplicationBuilder", () => {
  it("wires services, routes, navigation and translations from every module", async () => {
    const shell = defineModule({
      id: "shell",
      translations: {"pt-BR": async () => ({default: {title: "Início"}})},
    });
    const feed = defineModule({
      id: "feed",
      dependsOn: [shell],
      // Depends on a platform service: works because factories are lazy.
      services: (services) => services.singleton(GreetingToken, (c) => `olá, ${c.resolve(NameToken)}`),
      routes: [{path: "/", layout: Layout, lazy: page}],
      navigation: [{id: "feed", label: "core:loading", to: "/", slots: ["sidebar"]}],
    });

    const app = await createApplication(options).usePlatform(platform).useModules([feed, shell]).build();

    expect(app.services.resolve(GreetingToken)).toBe("olá, browser");
    expect(
      app.services
        .resolve(NavigationToken)
        .items("sidebar")
        .map((item) => item.id),
    ).toEqual(["feed"]);
    expect(app.services.resolve(LocalizationToken).i18n.t("shell:title" as never)).toBe("Início");
    expect(app.router.routes.map((route) => route.id)).toEqual(["layout:app", "not-found"]);

    await app.dispose();
  });

  it("boots the platform first, then modules in dependency order", async () => {
    const order: string[] = [];
    const shell = defineModule({
      id: "shell",
      boot: () => {
        order.push("shell");
      },
    });
    const feed = defineModule({
      id: "feed",
      dependsOn: [shell],
      boot: () => {
        order.push("feed");
      },
    });

    const app = await createApplication(options)
      .usePlatform(
        definePlatform({
          ...platform,
          boot: () => {
            order.push("platform");
          },
        }),
      )
      .useModules([feed, shell])
      .build();

    expect(order).toEqual(["platform", "shell", "feed"]);
    await app.dispose();
  });

  it("wraps failures with the owner and keeps the cause", async () => {
    const cause = new Error("boom");
    const broken = defineModule({
      id: "broken",
      boot: () => {
        throw cause;
      },
    });

    await expect(createApplication(options).usePlatform(platform).useModules([broken]).build()).rejects.toMatchObject({
      code: "module_boot_failed",
      message: expect.stringContaining('"broken"'),
      cause,
    });
  });

  it("forbids registering services after the register phase", async () => {
    const late = defineModule({
      id: "late",
      boot: ({services}) => {
        // The boot context only exposes the resolver; casting simulates misuse.
        (services as unknown as {value: (t: symbol, v: unknown) => void}).value(createToken("Late"), 1);
      },
    });

    await expect(createApplication(options).usePlatform(platform).useModules([late]).build()).rejects.toMatchObject({
      cause: expect.objectContaining({code: "container_sealed"}),
    });
  });

  it("requires exactly one platform and builds only once", async () => {
    await expect(createApplication(options).build()).rejects.toMatchObject({code: "platform_missing"});
    expect(() => createApplication(options).usePlatform(platform).usePlatform(platform)).toThrow(
      expect.objectContaining({code: "platform_already_set"}),
    );

    const builder = createApplication(options).usePlatform(platform);
    await builder.build();
    await expect(builder.build()).rejects.toMatchObject({code: "application_already_built"});
  });
});
