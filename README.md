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

## Install (workspace)

```json
{
  "dependencies": {
    "@zovuh/react-core": "*"
  }
}
```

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

`mount()` renders once. Calling it again throws `application_already_mounted`. The function it returns unmounts and resolves when dispose finishes.

`dispose()` runs `onDispose`, then module hooks in **reverse boot order**, then the platform, then the router and the DI container. A hook that throws does not skip the remaining steps. Afterwards `dispose()` rejects with that step's error when only one failed, or with `application_dispose_failed` when several did.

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

## Roadmap (later)

Navigation badges, telemetry port, CLI scaffold.
