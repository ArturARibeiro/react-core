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

    const started = performance.now();
    const app = await createApplication(options).usePlatform(platform).useModules(modules).build();

    expect(peak).toBe(4);
    expect(performance.now() - started).toBeLessThan(70); // 4 x 20ms in sequence would be 80ms+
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
