/**
 * Minimal host for `@zovuh/react-core`.
 *
 * Checklist of ports a real app usually registers (via platform or modules):
 * - AppConfigToken          (platform)
 * - ApiTransportToken       (platform) — when calling a backend
 * - AuthSessionToken        (platform) — when there is a signed-in user
 * - AccessPolicyToken       (module)   — required if any route/nav declares `access`
 * - RequestScopeToken       (module)   — optional extra headers per request
 *
 * Data libraries (React Query, etc.) wrap the tree with `providers`.
 */
import {createApplication} from "@zovuh/react-core/application";
import {AppConfigToken} from "@zovuh/react-core/config";
import {defineModule, definePlatform} from "@zovuh/react-core/module";

const platform = definePlatform({
  id: "browser",
  services(services) {
    services.value(AppConfigToken, Object.freeze({platform: "browser"}));
  },
  async dispose() {
    // Release platform resources (sockets, native handles…).
  },
});

const home = defineModule({
  id: "home",
  routes: [
    {
      path: "/",
      lazy: async () => ({
        Component: () => <main>Hello from @zovuh/react-core</main>,
      }),
    },
  ],
  translations: {
    en: async () => ({default: {title: "Home"}}),
    "pt-BR": async () => ({default: {title: "Início"}}),
  },
  navigation: [{id: "home", label: "home:title" as never, to: "/", slots: ["sidebar"]}],
  async boot() {
    // Start background work after DI is sealed.
  },
  async dispose() {
    // Tear down module resources (subscriptions, caches…).
  },
});

const root = document.getElementById("root");
if (!root) {
  throw new Error("#root missing");
}

const app = await createApplication({
  i18n: {defaultLocale: "en", supportedLocales: ["en", "pt-BR"]},
  debug: true,
  resolveHome: () => "/",
  onMount(application) {
    console.info("mounted", application.inspect());
  },
  onDispose() {
    console.info("disposed");
  },
})
  .usePlatform(platform)
  .useModules([home])
  .build();

app.mount(root);
