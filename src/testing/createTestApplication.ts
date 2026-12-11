import type {ReactNode} from "react";
import {createMemoryRouter, type RouteObject} from "react-router";

import {type Application, type ApplicationOptions, createApplication} from "@zovuh/react-core/application";
import type {ModuleDefinition, PlatformDefinition} from "@zovuh/react-core/module";

import {createFakePlatform} from "./createFakePlatform.js";

export type CreateTestApplicationOptions = {
  readonly modules?: readonly ModuleDefinition[];
  readonly platform?: PlatformDefinition;
  readonly initialEntries?: string[];
  readonly i18n?: ApplicationOptions["i18n"];
  readonly debug?: boolean;
  readonly providers?: (children: ReactNode) => ReactNode;
  readonly onMount?: ApplicationOptions["onMount"];
  readonly onDispose?: ApplicationOptions["onDispose"];
};

/** Builds an application with `createMemoryRouter` for tests. */
export async function createTestApplication(options: CreateTestApplicationOptions = {}): Promise<Application> {
  const initialEntries = options.initialEntries ?? ["/"];
  return createApplication({
    i18n: options.i18n ?? {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]},
    createRouter: (routes: RouteObject[]) => createMemoryRouter(routes, {initialEntries}),
    debug: options.debug,
    providers: options.providers,
    onMount: options.onMount,
    onDispose: options.onDispose,
  })
    .usePlatform(options.platform ?? createFakePlatform())
    .useModules(options.modules ?? [])
    .build();
}
