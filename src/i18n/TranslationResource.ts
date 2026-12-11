import type {Locale} from "./I18nConfig.js";

/** Nested key → message tree of one namespace in one locale. */
export type TranslationResource = {
  readonly [key: string]: string | TranslationResource;
};

/** Lazy loader of a translation file: `() => import("./i18n/pt-BR")`. */
export type TranslationLoader = () => Promise<{default: TranslationResource}>;

/** Loaders of one namespace, per locale. A missing locale falls back to the default one. */
export type TranslationLoaders = Readonly<Partial<Record<Locale, TranslationLoader>>>;
