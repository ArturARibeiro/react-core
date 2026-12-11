# Reference host

Runnable Vite app on top of `@zovuh/react-core`. From the package root:

```bash
npm run dev
```

What it shows:

- `shell` and `news`, with `news` depending on `shell`
- one shared layout and a `sidebar` slot (`useNavigation`, `usePrefetchRoute`, `useCan`)
- a policy that honors kind, every `permission`, and `anyPermission`
- `news` gated by `AppConfig.features.news` — open `/?news=0` to leave it out
- the diagnostics overlay (`debug: true`)

The principal switcher is in-memory. Anonymous visits to `/news` redirect to `/login`. `editor` has `news.publish` (any-permission). `admin` also opens `/audit` (kind plus `news.view`).
