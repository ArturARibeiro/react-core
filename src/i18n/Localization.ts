import {createInstance, type i18n as I18n} from "i18next";

import {createToken} from "@zovuh/react-core/di";
import {AppError} from "@zovuh/react-core/error";

import type {I18nConfig, Locale} from "./I18nConfig.js";
import type {TranslationRegistry} from "./TranslationRegistry.js";

/**
 * Owns the app's i18next instance (isolated, never the global one) and the
 * active locale. Components translate with react-i18next hooks; services can
 * resolve `LocalizationToken` and use `i18n.t`.
 */
export class Localization {
  readonly i18n: I18n;
  private readonly config: I18nConfig;
  private readonly registry: TranslationRegistry;
  private readonly loaded = new Set<Locale>();

  private constructor(i18n: I18n, config: I18nConfig, registry: TranslationRegistry) {
    this.i18n = i18n;
    this.config = config;
    this.registry = registry;
  }

  static async create(config: I18nConfig, registry: TranslationRegistry): Promise<Localization> {
    if (!config.supportedLocales.includes(config.defaultLocale)) {
      throw new AppError("locale_unsupported", `Default locale "${config.defaultLocale}" is not in supportedLocales.`);
    }

    const i18n = createInstance();
    const localization = new Localization(i18n, config, registry);

    await i18n.init({
      lng: config.defaultLocale,
      fallbackLng: config.defaultLocale,
      supportedLngs: config.supportedLocales,
      ns: registry.namespaces(),
      defaultNS: false,
      resources: {},
      partialBundledLanguages: true,
      // React already escapes rendered strings.
      interpolation: {escapeValue: false},
      returnNull: false,
    });

    await localization.loadLocale(config.defaultLocale);
    localization.syncDocumentLanguage(config.defaultLocale);

    return localization;
  }

  get locale(): Locale {
    return this.i18n.resolvedLanguage ?? this.config.defaultLocale;
  }

  get supportedLocales(): readonly Locale[] {
    return this.config.supportedLocales;
  }

  async changeLocale(locale: Locale): Promise<void> {
    if (!this.config.supportedLocales.includes(locale)) {
      throw new AppError("locale_unsupported", `Locale "${locale}" is not supported.`);
    }

    await this.loadLocale(locale);
    await this.i18n.changeLanguage(locale);
    this.syncDocumentLanguage(locale);
  }

  private async loadLocale(locale: Locale): Promise<void> {
    if (this.loaded.has(locale)) {
      return;
    }

    const resources = await this.registry.load(locale);
    for (const [namespace, resource] of Object.entries(resources)) {
      this.i18n.addResourceBundle(locale, namespace, resource, true, true);
    }
    this.loaded.add(locale);
  }

  private syncDocumentLanguage(locale: Locale): void {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }
}

export const LocalizationToken = createToken<Localization>("Localization");
