# `@zovuh/react-core`

Generic orchestrator for modular, monolithic React applications.

Hosts register one **platform** (runtime adapters) and many **modules** (features). The builder wires DI, routes, navigation, i18n and access guards, then mounts through `AppRoot`.

## Layout

```text
src/
  application/     # createApplication, Application, builder
  module/          # defineModule/Platform, graph, contract validation
  platform/
  ports/           # api, auth, access, config
  routing/
  navigation/
  i18n/
  ui/
  di/
  error/
  diagnostics/     # ApplicationSnapshot / inspect types
  testing/         # test helpers
examples/minimal/  # smallest host
examples/host/     # runnable Vite host (`npm run dev`)
```

Public imports stay short (`@zovuh/react-core/api`, …) via `package.json` `exports`.

## Scripts

`npm test` runs Vitest. `npm run typecheck` checks the library and the host. `npm run dev` serves [`examples/host`](examples/host).

`npm run ci` runs what the CI workflow runs (typecheck, tests, build, `verify:dist`, `publint` + `attw`, size budget). `npm run bench` measures build time for 500 modules, boot time (parallel vs sequential) and `resolve` against the built package; compare runs on the same machine before and after a change.

## Install

```bash
npm i @zovuh/react-core react react-dom react-router i18next react-i18next
```

The package is ESM only and ships no runtime dependencies of its own: everything it builds on is a peer.

## Peers

`react`, `react-dom`, `react-router`, `i18next`, `react-i18next`

Data fetching is **not** a peer — wrap the router with `providers`.

## Quick start

See [`examples/minimal`](examples/minimal) for a full file. Condensed:

```ts
import {createApplication} from "@zovuh/react-core/application";
import {defineModule, definePlatform} from "@zovuh/react-core/module";

const app = await createApplication({
  i18n: {defaultLocale: "en", supportedLocales: ["en"]},
  debug: true,
  providers: (children) => children,
  onMount: (application) => console.log(application.inspect()),
})
  .usePlatform(platform)
  .useModules([home])
  .build();

app.mount(document.getElementById("root")!);
```

## Ports (host implements)

| Port | Package |
|------|---------|
| `ApiTransport` | `@zovuh/react-core/api` |
| `RequestScope` (optional) | `@zovuh/react-core/api` |
| `AuthSession` | `@zovuh/react-core/auth` |
| `AccessPolicy` | `@zovuh/react-core/access` |
| `AppConfig` | `@zovuh/react-core/config` |
| `Telemetry` (optional) | `@zovuh/react-core/telemetry` |
| `NavigationBadgeSource` (optional) | `@zovuh/react-core/navigation` |

After both auth and access are registered, `bindSessionToPolicy(session, policy)` (from `@zovuh/react-core/auth`) forwards session changes so `useCan` / `useNavigation` refresh. The policy must expose `notify()`.

## Lifecycle

```ts
defineModule({
  id: "feed",
  boot: async ({services}) => { /* start */ },
  dispose: async ({services}) => { /* stop */ },
});

createApplication({
  onMount: async (app) => {},
  onDispose: async (app) => {},
  // …
});
```

`mount(element, options?)` accepts `strictMode` (default `true`) and forwards `onUncaughtError`, `onCaughtError`, `onRecoverableError` and `identifierPrefix` to React's `createRoot`.

`mount()` renders once. Calling it again throws `application_already_mounted`. The function it returns unmounts and resolves when dispose finishes.

`dispose()` runs `onDispose`, then module hooks in **reverse boot order**, then the platform, then the router and the DI container. A hook that throws does not skip the remaining steps. Afterwards `dispose()` rejects with that step's error when only one failed, or with `application_dispose_failed` when several did.

## Startup

`build()` is awaited before the first render, so everything it waits for delays the first screen.

- **Boot is parallel by default.** Modules that do not depend on each other boot together; a module always boots after everything in its `dependsOn`. A level finishes when all of its hooks settled, then a failure is rethrown (first in module order). Set `bootMode: "sequential"` to boot one at a time in dependency order. Do not rely on the registration order between modules that are independent of each other.
- **`bootTimeoutMs`** turns a hook that never settles into `platform_boot_timeout` / `module_boot_timeout`. The hook is not cancelled; its late result is ignored.
- **Translations.** The default locale loads while the boot hooks run, and `build()` waits for it before creating the router. A `boot` hook that translates should `await services.resolve(LocalizationToken).ready` first.
- **`lazyTranslations: true`** on a module loads its namespace when one of its routes is about to render, instead of at startup. Use it for modules whose text only appears on their own pages: navigation labels and anything shown by the shell stay untranslated until the module's first route loads.

```ts
createApplication({
  i18n: {defaultLocale: "en", supportedLocales: ["en", "pt-BR"]},
  bootMode: "parallel", // default
  bootTimeoutMs: 10_000,
});
```

## Lazy modules

For large apps, keep domain modules out of the entry bundle until they are opened:

```ts
import {defineLazyModule} from "@zovuh/react-core/module";

const news = defineLazyModule({
  id: "news",
  dependsOn: [shell],
  enabled: (s) => s.resolve(AppConfigToken).features.news,
  routePrefixes: ["/news"],
  navigation: [{id: "news", label: "shell:nav.news", to: "/news", slots: ["sidebar"]}],
  load: () => import("./news").then((m) => m.news), // ModuleDefinition with the same id
});

createApplication({...}).usePlatform(platform).useModules([shell, news]).build();
```

- The descriptor (`id`, `dependsOn`, `enabled`, `routePrefixes`, optional nav stubs) stays in the entry. `load` must be a real `import()` so `enabled: false` ships no chunk.
- The first navigation under a prefix (or `app.loadModule("news")`) imports the body, registers services/routes, boots, and patches the router.
- Eager modules cannot depend on lazy ones. Lazy → lazy is fine (dependencies load first). Prefixes of distinct lazy modules must not overlap.
- See [`examples/host`](examples/host): `news` is lazy; try `?news=0` to keep it disabled.

## Services that need cleanup

```ts
services.singleton(SocketToken, () => openSocket(), {dispose: (socket) => socket.close()});
```

On `dispose()`, after modules and the platform, the container disposes the singletons that were actually created, newest first. A failing cleanup does not stop the others.

Before `seal()`, `overrideValue` / `overrideSingleton` replace a registration (tests and fake adapters). Lazy module load may register **new** tokens after seal; it cannot overwrite existing ones.

## Access checks and cost

`AccessPolicy.authorize()` runs for every guarded route that matches a navigation (layout and page), so it is on the navigation hot path. Answer it from memory (cache the session and permissions in the policy); it should not hit the network on every call. `can()` and `snapshot()` are synchronous and run during render.

## Diagnostics

```ts
const snapshot = app.inspect();
// platformId, modules, routes, navigation, services, i18n, boot timings
```

With `debug: true`, the builder records phase timings, logs the snapshot, treats nav/route `access` mismatches as errors (otherwise `console.warn`), and `AppRoot` renders a diagnostics overlay (module graph, boot timings, route owners).

## Module contract

At `build()`, the orchestrator validates among other things:

- dependency graph (duplicates, cycles, missing deps)
- `enabled`: a gate that is off keeps the module in the snapshot but skips its services, routes, navigation, translations and boot. An enabled module cannot depend on a disabled one
- `AccessPolicy` present when `access` is declared
- translations include the app `defaultLocale`
- root navigation items declare at least one `slot`
- unique navigation ids (and routes)

## Access decision

`accessGranted(requirement, subject, isKindAtLeast)` checks kind, every `permission`, and one of `anyPermission` against a principal the policy already loaded. Kind order defaults to equality; pass the host's ladder when kinds are cumulative. The policy stays in the identity module.

## Slots

Navigation slots are strings until the host augments `NavigationSlotCatalog` (same pattern as permissions). After that, only declared slots type-check.

## Testing

```ts
import {createTestApplication, testPermission, createFakePlatform} from "@zovuh/react-core/testing";

const app = await createTestApplication({
  modules: [feed],
  initialEntries: ["/"],
});
```

## Augmentations

```ts
declare module "@zovuh/react-core/access/PermissionCatalog" {
  interface PermissionCatalog extends Record<PermissionCodesOf<typeof NewsPermission>, true> {}
}

declare module "@zovuh/react-core/access/PrincipalKind" {
  interface PrincipalKindCatalog {
    user: true;
    admin: true;
  }
}

declare module "@zovuh/react-core/auth/AuthSession" {
  interface SessionPrincipal {
    readonly kind: PrincipalKind;
  }
  interface SignInMethodMap {
    password: PasswordSignIn;
  }
}

declare module "@zovuh/react-core/navigation/NavigationSlot" {
  interface NavigationSlotCatalog {
    sidebar: true;
  }
}

declare module "@zovuh/react-core/config/AppConfig" {
  interface AppConfig {
    readonly apiUrl: string;
  }
}
```

## Navigation badges

`NavigationItem.badge` holds a static `{kind: "count"|"dot"|"label", ...}`. For live values, register `NavigationBadgeSource` and read with `useNavigationBadge(itemId, item.badge)`.

## Telemetry

Register `TelemetryToken` to receive `boot`, `module_load`, `access_denied` and `route_error` (unexpected route errors and stale chunks; not 404 or 403). No adapter means a silent no-op.

## Roadmap (later)

CLI scaffold, richer diagnostics overlay, generic contribution registries beyond navigation.
