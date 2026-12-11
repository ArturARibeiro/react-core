import {lazy, type ReactNode, Suspense} from "react";
import {I18nextProvider} from "react-i18next";
import {RouterProvider} from "react-router";

import type {Application} from "@zovuh/react-core/application";

import {ServiceContext} from "./ServiceContext.js";

/**
 * Loaded on demand so the overlay stays out of the main chunk (and out of
 * production bundles that never set `debug: true`).
 */
const DiagnosticsOverlay = lazy(async () => ({
  default: (await import("./DiagnosticsOverlay.js")).DiagnosticsOverlay,
}));

export type AppProviders = (children: ReactNode) => ReactNode;

export function AppRoot({app, providers}: {app: Application; providers?: AppProviders}) {
  const wrap = providers ?? app.providers;
  const tree = (
    <I18nextProvider i18n={app.localization.i18n}>
      <RouterProvider router={app.router} />
    </I18nextProvider>
  );

  return (
    <>
      <ServiceContext.Provider value={app.services}>{wrap ? wrap(tree) : tree}</ServiceContext.Provider>
      {app.debug ? (
        <Suspense fallback={null}>
          <DiagnosticsOverlay snapshot={app.inspect()} />
        </Suspense>
      ) : null}
    </>
  );
}
