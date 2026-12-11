import type {ReactNode} from "react";
import {I18nextProvider} from "react-i18next";
import {RouterProvider} from "react-router";

import type {Application} from "@zovuh/react-core/application";

import {DiagnosticsOverlay} from "./DiagnosticsOverlay.js";
import {ServiceContext} from "./ServiceContext.js";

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
      {app.debug ? <DiagnosticsOverlay snapshot={app.inspect()} /> : null}
    </>
  );
}
