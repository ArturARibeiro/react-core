/** BCP 47 locale tag, e.g. `"pt-BR"`. */
export type Locale = string;

export type I18nConfig = {
  /** Locale used at startup and as fallback for missing keys. */
  readonly defaultLocale: Locale;
  readonly supportedLocales: readonly Locale[];
};
