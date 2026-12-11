import {AppError} from "@zovuh/react-core/error";

import type {Locale} from "./I18nConfig.js";
import type {TranslationLoaders, TranslationResource} from "./TranslationResource.js";

export type NamespaceResources = Record<string, TranslationResource>;

/** Translation loaders per namespace (one namespace per module, named after its id). */
export class TranslationRegistry {
  private readonly loaders = new Map<string, TranslationLoaders>();

  add(namespace: string, loaders: TranslationLoaders): void {
    if (this.loaders.has(namespace)) {
      throw new AppError("translations_duplicated", `Translations for "${namespace}" are already registered.`);
    }
    this.loaders.set(namespace, loaders);
  }

  namespaces(): readonly string[] {
    return Array.from(this.loaders.keys());
  }

  /** Loads, in parallel, every namespace that has a file for `locale`. */
  async load(locale: Locale): Promise<NamespaceResources> {
    const entries = await Promise.all(
      Array.from(this.loaders, async ([namespace, loaders]) => {
        const loader = loaders[locale];
        if (!loader) {
          return undefined;
        }

        try {
          const module = await loader();
          return [namespace, module.default] as const;
        } catch (cause) {
          throw new AppError(
            "translations_load_failed",
            `Could not load "${locale}" translations for "${namespace}".`,
            {cause},
          );
        }
      }),
    );

    return Object.fromEntries(entries.filter((entry) => entry !== undefined));
  }
}
