# Minimal `@zovuh/react-core` host

Reference composition for a modular React app:

1. `definePlatform` — runtime adapters (`AppConfig`, later `ApiTransport` / `AuthSession`)
2. `defineModule` — routes, navigation, translations, `boot` / `dispose`
3. `createApplication` — wire, validate, boot, mount
4. `app.inspect()` — diagnostics snapshot (enable `debug: true` for boot timings)

This folder is documentation-as-code. The runnable host is [`examples/host`](../host) (`npm run dev` from the package root).

## Ports checklist

| Port | When |
|------|------|
| `AppConfigToken` | Always (platform) |
| `ApiTransportToken` | Calling a backend |
| `AuthSessionToken` | Signed-in sessions |
| `AccessPolicyToken` | Any route/nav with `access` |
| `RequestScopeToken` | Extra per-request headers |

## Lifecycle

- Modules boot in dependency order; dispose runs in **reverse**.
- `onMount` / `onDispose` on `createApplication` wrap the whole app.
