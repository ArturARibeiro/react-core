import {useMemo, useSyncExternalStore} from "react";
import {NavLink, Outlet} from "react-router";

import {AccessPolicyToken} from "@zovuh/react-core/access";
import {defineModule} from "@zovuh/react-core/module";
import {defineLayout} from "@zovuh/react-core/routing";
import {useCan, useNavigation, usePrefetchRoute, useService, useTranslateKey} from "@zovuh/react-core/ui";

import {NewsPermission} from "./permissions";
import {DemoPolicy, policy, type PrincipalMode} from "./policy";

export const shellLayout = defineLayout({
  key: "shell",
  lazy: async () => ({Component: ShellFrame}),
});

const modes = ["anonymous", "user", "editor", "admin"] as const satisfies readonly PrincipalMode[];

function ShellFrame() {
  const items = useNavigation("sidebar");
  const translate = useTranslateKey();
  const prefetch = usePrefetchRoute();
  const canNews = useCan({anyPermission: [NewsPermission.View, NewsPermission.Publish]});
  const session = useService(AccessPolicyToken);
  const store = useMemo(
    () => ({subscribe: session.subscribe.bind(session), snapshot: session.snapshot.bind(session)}),
    [session],
  );
  useSyncExternalStore(store.subscribe, store.snapshot);
  const mode = session instanceof DemoPolicy ? session.mode : "anonymous";

  return (
    <div className="shell">
      <header>
        <div>
          <strong>@zovuh/react-core</strong>
          <p>{canNews ? "You can open news." : "You cannot open news."}</p>
        </div>
        <div className="switch" role="group" aria-label="Principal">
          {modes.map((next) => (
            <button
              key={next}
              type="button"
              aria-pressed={mode === next}
              onClick={() => {
                if (session instanceof DemoPolicy) {
                  session.use(next);
                }
              }}
            >
              {next}
            </button>
          ))}
        </div>
      </header>
      <div className="body">
        <nav aria-label="Sidebar">
          {items.map((item) => (
            <NavLink
              key={item.id}
              to={item.to}
              onMouseEnter={() => prefetch(item.to)}
              onFocus={() => prefetch(item.to)}
            >
              {translate(item.label)}
            </NavLink>
          ))}
        </nav>
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function HomePage() {
  const translate = useTranslateKey();
  return <h1>{translate("shell:home")}</h1>;
}

function LoginPage() {
  const translate = useTranslateKey();
  return <h1>{translate("shell:login")}</h1>;
}

export const shell = defineModule({
  id: "shell",
  services: (services) => {
    services.value(AccessPolicyToken, policy);
  },
  routes: [
    {path: "/", layout: shellLayout, lazy: async () => ({Component: HomePage})},
    {path: "/login", layout: shellLayout, lazy: async () => ({Component: LoginPage})},
  ],
  navigation: [{id: "home", label: "shell:home", to: "/", slots: ["sidebar"], order: 0}],
  translations: {
    en: async () => ({
      default: {home: "Home", login: "Sign in", "nav.news": "News", "nav.audit": "Audit"},
    }),
    "pt-BR": async () => ({
      default: {home: "Início", login: "Entrar", "nav.news": "Notícias", "nav.audit": "Auditoria"},
    }),
  },
});
