import type {ReactNode} from "react";
import {createMemoryRouter, type RouteObject} from "react-router";

import {
  type Application,
  type ApplicationOptions,
  type CreateRouterOptions,
  createApplication,
} from "@zovuh/react-core/application";
import type {AnyModuleDefinition, PlatformDefinition} from "@zovuh/react-core/module";

import {createFakePlatform} from "./createFakePlatform.js";

export type CreateTestApplicationOptions = {
  readonly modules?: readonly AnyModuleDefinition[];
  readonly platform?: PlatformDefinition;
  readonly initialEntries?: string[];
  readonly i18n?: ApplicationOptions["i18n"];
  readonly debug?: boolean;
  readonly providers?: (children: ReactNode) => ReactNode;
  readonly onMount?: ApplicationOptions["onMount"];
  readonly onDispose?: ApplicationOptions["onDispose"];
  readonly bootMode?: ApplicationOptions["bootMode"];
  readonly bootTimeoutMs?: ApplicationOptions["bootTimeoutMs"];
};

/** Builds an application with `createMemoryRouter` for tests. */
export async function createTestApplication(options: CreateTestApplicationOptions = {}): Promise<Application> {
  const initialEntries = options.initialEntries ?? ["/"];
  return createApplication({
    i18n: options.i18n ?? {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]},
    createRouter: (routes: RouteObject[], routerOptions?: CreateRouterOptions) =>
      createMemoryRouter(routes, {initialEntries, ...routerOptions}),
    debug: options.debug,
    providers: options.providers,
    onMount: options.onMount,
    onDispose: options.onDispose,
    bootMode: options.bootMode,
    bootTimeoutMs: options.bootTimeoutMs,
  })
    .usePlatform(options.platform ?? createFakePlatform())
    .useModules(options.modules ?? [])
    .build();
}
