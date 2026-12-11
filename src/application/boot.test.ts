import {createMemoryRouter} from "react-router";
import {describe, expect, it, vi} from "vitest";

import {defineModule, definePlatform} from "@zovuh/react-core/module";

import {createApplication} from "./createApplication.js";

const options = {
  i18n: {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]},
  createRouter: (routes: Parameters<typeof createMemoryRouter>[0]) => createMemoryRouter(routes),
};

const platform = definePlatform({id: "browser", services: () => undefined});
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe("module boot", () => {
  it("boots independent modules at the same time by default", async () => {
    let running = 0;
    let peak = 0;
    const boot = async () => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(20);
      running -= 1;
    };
    const modules = ["a", "b", "c", "d"].map((id) => defineModule({id, boot}));

    const app = await createApplication(options).usePlatform(platform).useModules(modules).build();

    expect(peak).toBe(4);
    await app.dispose();
  });

  it("boots one module at a time with bootMode: sequential", async () => {
    let running = 0;
    let peak = 0;
    const boot = async () => {
      running += 1;
      peak = Math.max(peak, running);
      await sleep(5);
      running -= 1;
    };
    const modules = ["a", "b", "c"].map((id) => defineModule({id, boot}));

    const app = await createApplication({...options, bootMode: "sequential"})
      .usePlatform(platform)
      .useModules(modules)
      .build();

    expect(peak).toBe(1);
    await app.dispose();
  });

  it("never starts a module before everything it depends on has finished booting", async () => {
    const events: string[] = [];
    const base = defineModule({
      id: "base",
      boot: async () => {
        events.push("base:start");
        await sleep(20);
        events.push("base:end");
      },
    });
    const sibling = defineModule({
      id: "sibling",
      boot: async () => {
        events.push("sibling:start");
        await sleep(5);
        events.push("sibling:end");
      },
    });
    const feature = defineModule({
      id: "feature",
      dependsOn: [base],
      boot: () => {
        events.push("feature:start");
      },
    });

    const app = await createApplication(options)
      .usePlatform(platform)
      .useModules([feature, base, sibling])
      .build();

    expect(events.indexOf("feature:start")).toBeGreaterThan(events.indexOf("base:end"));
    expect(events.indexOf("sibling:start")).toBeLessThan(events.indexOf("base:end"));
    await app.dispose();
  });

  it("waits for sibling boots to settle before failing the build, and reports the first failure in module order", async () => {
    let siblingFinished = false;
    const slow = defineModule({
      id: "slow",
      boot: async () => {
        await sleep(30);
        siblingFinished = true;
      },
    });
    const broken = defineModule({
      id: "broken",
      boot: () => {
        throw new Error("boom");
      },
    });

    await expect(
      createApplication(options).usePlatform(platform).useModules([slow, broken]).build(),
    ).rejects.toMatchObject({code: "module_boot_failed", message: expect.stringContaining('"broken"')});
    expect(siblingFinished).toBe(true);
  });

  it("records boot timings in module order even when they finish out of order", async () => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    const slow = defineModule({id: "slow", boot: () => sleep(25)});
    const fast = defineModule({id: "fast", boot: () => undefined});

    const app = await createApplication({...options, debug: true})
      .usePlatform(platform)
      .useModules([slow, fast])
      .build();

    expect(app.inspect().boot.filter((entry) => entry.phase === "boot").map((entry) => entry.owner)).toEqual([
      "browser",
      "slow",
      "fast",
    ]);
    await app.dispose();
    vi.restoreAllMocks();
  });
});

describe("bootTimeoutMs", () => {
  it("fails with module_boot_timeout naming the module", async () => {
    const hung = defineModule({id: "hung", boot: () => new Promise<void>(() => undefined)});

    await expect(
      createApplication({...options, bootTimeoutMs: 20}).usePlatform(platform).useModules([hung]).build(),
    ).rejects.toMatchObject({code: "module_boot_timeout", message: expect.stringContaining('"hung"')});
  });

  it("fails with platform_boot_timeout for the platform", async () => {
    const hungPlatform = definePlatform({
      id: "browser",
      services: () => undefined,
      boot: () => new Promise<void>(() => undefined),
    });

    await expect(createApplication({...options, bootTimeoutMs: 20}).usePlatform(hungPlatform).build()).rejects.toMatchObject({
      code: "platform_boot_timeout",
    });
  });

  it("does not interfere with hooks that finish in time", async () => {
    const ok = defineModule({id: "ok", boot: () => sleep(5)});

    const app = await createApplication({...options, bootTimeoutMs: 500}).usePlatform(platform).useModules([ok]).build();

    await app.dispose();
  });

  it("does not leave an unhandled rejection when a timed-out hook fails later", async () => {
    // Vitest fails the whole run on an unhandled rejection, so reaching the end is the assertion.
    const late = defineModule({
      id: "late",
      boot: async () => {
        await sleep(40);
        throw new Error("too late");
      },
    });

    await expect(
      createApplication({...options, bootTimeoutMs: 10}).usePlatform(platform).useModules([late]).build(),
    ).rejects.toMatchObject({code: "module_boot_timeout"});
    await sleep(60);
  });
});

describe("lazy translations", () => {
  const Page = () => null;

  it("loads a lazyTranslations module's namespace before its route renders, and not at startup", async () => {
    const loadAdmin = vi.fn(async () => ({default: {title: "Admin"}}));
    const admin = defineModule({
      id: "admin",
      lazyTranslations: true,
      translations: {"pt-BR": loadAdmin},
      routes: [{path: "/admin", lazy: async () => ({Component: Page})}],
    });

    const app = await createApplication({
      ...options,
      createRouter: (routes) => createMemoryRouter(routes, {initialEntries: ["/"]}),
    })
      .usePlatform(platform)
      .useModules([admin])
      .build();

    expect(loadAdmin).not.toHaveBeenCalled();
    expect(app.inspect().i18n.namespaces).toContain("admin");

    await app.router.navigate("/admin");
    await vi.waitFor(() => expect(app.router.state.location.pathname).toBe("/admin"));

    expect(loadAdmin).toHaveBeenCalledTimes(1);
    expect(app.localization.i18n.t("admin:title" as never)).toBe("Admin");
    await app.dispose();
  });

  it("leaves modules without lazyTranslations loading up front", async () => {
    const loadFeed = vi.fn(async () => ({default: {title: "Feed"}}));
    const feed = defineModule({id: "feed", translations: {"pt-BR": loadFeed}});

    const app = await createApplication(options).usePlatform(platform).useModules([feed]).build();

    expect(loadFeed).toHaveBeenCalledTimes(1);
    await app.dispose();
  });

  it("starts loading translations while boot hooks run, and waits for them before returning", async () => {
    const order: string[] = [];
    let releaseTranslations!: () => void;
    const feed = defineModule({
      id: "feed",
      translations: {
        "pt-BR": async () => {
          order.push("translations:start");
          await new Promise<void>((resolve) => (releaseTranslations = resolve));
          order.push("translations:end");
          return {default: {title: "Feed"}};
        },
      },
      boot: async () => {
        order.push("boot:start");
        await vi.waitFor(() => expect(releaseTranslations).toBeTypeOf("function"));
        releaseTranslations();
        order.push("boot:end");
      },
    });

    const app = await createApplication(options).usePlatform(platform).useModules([feed]).build();

    expect(order.indexOf("translations:start")).toBeLessThan(order.indexOf("boot:end"));
    expect(order.at(-1)).toBe("translations:end");
    expect(app.localization.i18n.t("feed:title" as never)).toBe("Feed");
    await app.dispose();
  });
});
