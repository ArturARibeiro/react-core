import {AppError} from "@zovuh/react-core/error";

import type {Locale} from "./I18nConfig.js";
import type {TranslationLoaders, TranslationResource} from "./TranslationResource.js";

export type NamespaceResources = Record<string, TranslationResource>;

export type TranslationNamespaceOptions = {
  /**
   * Eager namespaces are loaded before the app renders (the default). A lazy one is loaded
   * by `Localization.ensureNamespaces`, which the router does before rendering the owner's routes.
   */
  readonly eager?: boolean;
};

/** Translation loaders per namespace (one namespace per module, named after its id). */
export class TranslationRegistry {
  private readonly loaders = new Map<string, TranslationLoaders>();
  private readonly lazy = new Set<string>();

  add(namespace: string, loaders: TranslationLoaders, options: TranslationNamespaceOptions = {}): void {
    if (this.loaders.has(namespace)) {
      throw new AppError("translations_duplicated", `Translations for "${namespace}" are already registered.`);
    }
    this.loaders.set(namespace, loaders);
    if (options.eager === false) {
      this.lazy.add(namespace);
    }
  }

  has(namespace: string): boolean {
    return this.loaders.has(namespace);
  }

  namespaces(): readonly string[] {
    return Array.from(this.loaders.keys());
  }

  /** Namespaces that must be present before the first render. */
  eagerNamespaces(): readonly string[] {
    return this.namespaces().filter((namespace) => !this.lazy.has(namespace));
  }

  /**
   * Loads, in parallel, every namespace in `only` (all of them when omitted) that has
   * a file for `locale`.
   */
  async load(locale: Locale, only?: readonly string[]): Promise<NamespaceResources> {
    const wanted = only ? new Set(only) : undefined;
    const entries = await Promise.all(
      Array.from(this.loaders, async ([namespace, loaders]) => {
        if (wanted && !wanted.has(namespace)) {
          return undefined;
        }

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
