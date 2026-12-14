import {describe, expect, it, vi} from "vitest";

import {defineModule, definePlatform} from "@zovuh/react-core/module";
import {NavigationToken} from "@zovuh/react-core/navigation";
import {createTestApplication} from "@zovuh/react-core/testing";

describe("application lifecycle", () => {
  it("disposes modules in reverse boot order, then the platform", async () => {
    const order: string[] = [];
    const shell = defineModule({
      id: "shell",
      boot: () => {
        order.push("boot:shell");
      },
      dispose: () => {
        order.push("dispose:shell");
      },
    });
    const feed = defineModule({
      id: "feed",
      dependsOn: [shell],
      boot: () => {
        order.push("boot:feed");
      },
      dispose: () => {
        order.push("dispose:feed");
      },
    });

    const app = await createTestApplication({
      platform: definePlatform({
        id: "browser",
        services: () => undefined,
        boot: () => {
          order.push("boot:platform");
        },
        dispose: () => {
          order.push("dispose:platform");
        },
      }),
      modules: [feed, shell],
    });

    expect(order).toEqual(["boot:platform", "boot:shell", "boot:feed"]);

    await app.dispose();

    expect(order).toEqual([
      "boot:platform",
      "boot:shell",
      "boot:feed",
      "dispose:feed",
      "dispose:shell",
      "dispose:platform",
    ]);
  });

  it("runs onMount and onDispose app hooks", async () => {
    const onMount = vi.fn();
    const onDispose = vi.fn();
    const app = await createTestApplication({onMount, onDispose});

    const root = document.createElement("div");
    document.body.append(root);
    const unmount = app.mount(root);

    await vi.waitFor(() => expect(onMount).toHaveBeenCalledWith(app));

    await unmount();
    expect(onDispose).toHaveBeenCalledWith(app);
    root.remove();
  });

  it("mounts only once and refuses to mount after dispose", async () => {
    const app = await createTestApplication();
    const root = document.createElement("div");
    document.body.append(root);
    const unmount = app.mount(root);

    expect(() => app.mount(root)).toThrow(expect.objectContaining({code: "application_already_mounted"}));

    await unmount();
    expect(() => app.mount(root)).toThrow(expect.objectContaining({code: "application_disposed"}));
    root.remove();
  });

  it("finishes dispose when a module hook throws", async () => {
    const order: string[] = [];
    const app = await createTestApplication({
      platform: definePlatform({
        id: "browser",
        services: () => undefined,
        dispose: () => {
          order.push("platform");
        },
      }),
      modules: [
        defineModule({
          id: "feed",
          dispose: () => {
            throw new Error("feed");
          },
        }),
      ],
    });

    vi.spyOn(app.router, "dispose");
    await expect(app.dispose()).rejects.toMatchObject({code: "module_dispose_failed"});
    expect(order).toEqual(["platform"]);
    expect(app.router.dispose).toHaveBeenCalledOnce();
    expect(() => app.services.resolve(NavigationToken)).toThrow(expect.objectContaining({code: "service_missing"}));
  });

  it("reports every dispose failure and still clears the container", async () => {
    const order: string[] = [];
    const app = await createTestApplication({
      onDispose: () => {
        order.push("app");
        throw new Error("app");
      },
      platform: definePlatform({
        id: "browser",
        services: () => undefined,
        dispose: () => {
          order.push("platform");
        },
      }),
      modules: [
        defineModule({
          id: "feed",
          dispose: () => {
            order.push("feed");
            throw new Error("feed");
          },
        }),
      ],
    });

    vi.spyOn(app.router, "dispose").mockImplementation(() => {
      throw new Error("router");
    });

    await expect(app.dispose()).rejects.toMatchObject({code: "application_dispose_failed"});
    expect(order).toEqual(["app", "feed", "platform"]);
    expect(() => app.services.resolve(NavigationToken)).toThrow(expect.objectContaining({code: "service_missing"}));
  });

  it("exposes an inspect snapshot after build", async () => {
    const shell = defineModule({
      id: "shell",
      translations: {"pt-BR": async () => ({default: {title: "Home"}})},
      navigation: [{id: "home", label: "core:loading", to: "/", slots: ["sidebar"]}],
      routes: [{path: "/", lazy: async () => ({Component: () => null})}],
    });

    const app = await createTestApplication({modules: [shell], debug: true});
    const snapshot = app.inspect();

    expect(snapshot.platformId).toBe("test");
    expect(snapshot.modules).toEqual([{id: "shell", dependsOn: [], enabled: true, lazy: false, loaded: true}]);
    expect(snapshot.routes.some((route) => route.path === "/")).toBe(true);
    expect(snapshot.navigation.map((item) => item.id)).toEqual(["home"]);
    expect(snapshot.i18n.namespaces).toEqual(expect.arrayContaining(["core", "shell"]));
    expect(snapshot.boot.length).toBeGreaterThan(0);

    await app.dispose();
  });

  it("renders the diagnostics overlay when debug is on", async () => {
    const shell = defineModule({
      id: "shell",
      routes: [{path: "/", lazy: async () => ({Component: () => null})}],
    });
    const app = await createTestApplication({modules: [shell], debug: true});
    const root = document.createElement("div");
    document.body.append(root);
    const unmount = app.mount(root);

    await vi.waitFor(() => {
      expect(root.querySelector("[data-zovuh-diagnostics]")?.textContent).toContain("shell");
    });
    expect(root.querySelector("[data-zovuh-diagnostics]")?.textContent).toContain("/");
    expect(root.querySelector("[data-zovuh-diagnostics]")?.textContent).toContain("boot");

    await unmount();
    root.remove();
  });

  it("hides the diagnostics overlay unless debug is on", async () => {
    const app = await createTestApplication();
    const root = document.createElement("div");
    document.body.append(root);
    const unmount = app.mount(root);

    await vi.waitFor(() => {
      expect(root.childElementCount).toBeGreaterThan(0);
    });
    expect(root.querySelector("[data-zovuh-diagnostics]")).toBeNull();

    await unmount();
    root.remove();
  });
});
