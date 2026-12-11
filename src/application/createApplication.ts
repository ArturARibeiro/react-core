import {ApplicationBuilder, type ApplicationOptions} from "./ApplicationBuilder.js";

/**
 * Entry point of the core:
 *
 * ```ts
 * const app = await createApplication({i18n: {defaultLocale: "pt-BR", supportedLocales: ["pt-BR"]}})
 *   .usePlatform(platform)
 *   .useModules(modules)
 *   .build();
 * app.mount(document.getElementById("root")!);
 * ```
 */
export function createApplication(options: ApplicationOptions): ApplicationBuilder {
  return new ApplicationBuilder(options);
}
