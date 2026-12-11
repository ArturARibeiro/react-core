import {createMemoryRouter, Outlet} from "react-router";
import {afterEach, describe, expect, it, vi} from "vitest";

import {
  accessGranted,
  type AccessPolicy,
  AccessPolicyToken,
  type AccessRequirement,
  type PrincipalKind,
} from "@zovuh/react-core/access";
import {defineModule, definePlatform} from "@zovuh/react-core/module";
import {defineLayout} from "@zovuh/react-core/routing";
import {isKindAtLeast, testPermission} from "@zovuh/react-core/testing";
import {useNavigation} from "@zovuh/react-core/ui";

import {createApplication} from "./createApplication.js";

/** In-memory policy: who is signed in and with which permissions. */
class FakePolicy implements AccessPolicy {
  kind: PrincipalKind | null = null;
  permissions = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  signIn(kind: PrincipalKind, permissions: string[]): void {
    this.kind = kind;
    this.permissions = new Set(permissions);
    this.version++;
    this.listeners.forEach((listener) => listener());
  }

  async authorize(requirement: AccessRequirement, url: URL) {
    if (!this.kind) {
      return {type: "redirect", to: `/login?next=${url.pathname}`} as const;
    }
    return this.can(requirement) ? ({type: "granted"} as const) : ({type: "forbidden"} as const);
  }

  can(requirement: AccessRequirement): boolean {
    if (!this.kind) {
      return false;
    }
    return accessGranted(requirement, {kind: this.kind, permissions: [...this.permissions]}, isKindAtLeast);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot() {
    return this.version;
  }
}

const platform = definePlatform({id: "browser", services: () => {}});
const page = (text: string) => async () => ({Component: () => <p>{text}</p>});

function AdminShell() {
  const items = useNavigation("admin");
  return (
    <div>
      <nav>{items.map((item) => item.id).join(",")}</nav>
      <Outlet />
    </div>
  );
}

const AdminLayout = defineLayout({
  key: "admin",
  access: {kind: "admin"},
  lazy: async () => ({Component: AdminShell}),
});

async function build(policy: FakePolicy | null, path: string) {
  const module = defineModule({
    id: "news",
    services: (services) => {
      if (policy) {
        services.value(AccessPolicyToken, policy);
      }
    },
    routes: [
      {path: "/login", lazy: page("login")},
      {
        path: "/admin/news",
        layout: AdminLayout,
        access: {permission: testPermission("admin.news.view")},
        lazy: page("news list"),
      },
    ],
    navigation: [
      {
        id: "news",
        label: "core:loading",
        to: "/admin/news",
        slots: ["admin"],
        access: {permission: testPermission("admin.news.view")},
      },
      {id: "tenants", label: "core:loading", to: "/admin/tenant", slots: ["admin"], access: {kind: "platform"}},
      {
        id: "settings",
        label: "core:loading",
        to: "/admin/security",
        slots: ["admin"],
        children: [
          {id: "security", label: "core:loading", to: "/admin/security", slots: [], access: {kind: "platform"}},
        ],
      },
    ],
  });

  const app = await createApplication({
    i18n: {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]},
    createRouter: (routes) => createMemoryRouter(routes, {initialEntries: [path]}),
  })
    .usePlatform(platform)
    .useModules([module])
    .build();

  const root = document.createElement("div");
  document.body.append(root);
  const unmount = app.mount(root);
  cleanups.push(async () => {
    await unmount();
    root.remove();
  });

  return {app, root};
}

const cleanups: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  const pending = cleanups.splice(0);
  for (const cleanup of pending) {
    await cleanup();
  }
});

describe("access control", () => {
  it("redirects anonymous visitors to the policy's target", async () => {
    const {app, root} = await build(new FakePolicy(), "/admin/news");

    await vi.waitFor(() => expect(root.textContent).toBe("login"));
    expect(app.router.state.location).toMatchObject({pathname: "/login", search: "?next=/admin/news"});
  });

  it("renders 403 when signed in without the page permission", async () => {
    const policy = new FakePolicy();
    policy.signIn("admin", []);
    const {root} = await build(policy, "/admin/news");

    await vi.waitFor(() => expect(root.textContent).toContain("Você não tem permissão para acessar esta página."));
  });

  it("renders the page and only the navigation the principal can use", async () => {
    const policy = new FakePolicy();
    policy.signIn("admin", ["admin.news.view"]);
    const {root} = await build(policy, "/admin/news");

    await vi.waitFor(() => expect(root.textContent).toBe("newsnews list"));

    policy.signIn("platform", ["admin.news.view"]);
    await vi.waitFor(() => expect(root.querySelector("nav")?.textContent).toBe("news,tenants,settings"));
  });

  it("fails fast when access is declared but no policy is registered", async () => {
    await expect(build(null, "/")).rejects.toMatchObject({code: "access_policy_missing"});
  });
});
