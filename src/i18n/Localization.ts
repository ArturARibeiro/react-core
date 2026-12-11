import {createInstance, type i18n as I18n} from "i18next";

import {createToken} from "@zovuh/react-core/di";
import {AppError} from "@zovuh/react-core/error";

import type {I18nConfig, Locale} from "./I18nConfig.js";
import type {TranslationRegistry} from "./TranslationRegistry.js";

/**
 * Owns the app's i18next instance (isolated, never the global one) and the
 * active locale. Components translate with react-i18next hooks; services can
 * resolve `LocalizationToken` and use `i18n.t`.
 *
 * Only eager namespaces are loaded up front. Lazy ones (`lazyTranslations` on a module)
 * load through `ensureNamespaces`, and follow the locale when it changes afterwards.
 */
export class Localization {
  readonly i18n: I18n;
  /** Settles when the default locale's eager namespaces are loaded. `create()` awaits it for you. */
  readonly ready: Promise<void>;
  private readonly config: I18nConfig;
  private readonly registry: TranslationRegistry;
  private readonly loaded = new Set<string>();
  private readonly loading = new Map<string, Promise<void>>();
  private readonly ensured = new Set<string>();
  private changes = 0;

  private constructor(config: I18nConfig, registry: TranslationRegistry) {
    this.i18n = createInstance();
    this.config = config;
    this.registry = registry;
    this.ready = this.initialize();
    // The builder awaits `ready` later; keep a failure from being "unhandled" meanwhile.
    this.ready.catch(() => undefined);
  }

  /** Builds the instance and starts loading, without waiting. Await `ready` before relying on translations. */
  static start(config: I18nConfig, registry: TranslationRegistry): Localization {
    if (!config.supportedLocales.includes(config.defaultLocale)) {
      throw new AppError("locale_unsupported", `Default locale "${config.defaultLocale}" is not in supportedLocales.`);
    }
    return new Localization(config, registry);
  }

  static async create(config: I18nConfig, registry: TranslationRegistry): Promise<Localization> {
    const localization = Localization.start(config, registry);
    await localization.ready;
    return localization;
  }

  get locale(): Locale {
    return this.i18n.resolvedLanguage ?? this.config.defaultLocale;
  }

  get supportedLocales(): readonly Locale[] {
    return this.config.supportedLocales;
  }

  /**
   * Makes sure `namespaces` are loaded for the current locale (and the default one, used as
   * fallback). Safe to call often: loaded namespaces are skipped and concurrent calls share work.
   */
  async ensureNamespaces(namespaces: readonly string[]): Promise<void> {
    await this.ready;
    const known = namespaces.filter((namespace) => this.registry.has(namespace));
    known.forEach((namespace) => this.ensured.add(namespace));

    const locales = new Set([this.locale, this.config.defaultLocale]);
    await Promise.all(Array.from(locales, (locale) => this.load(locale, known)));
  }

  /** Switches locale. When calls overlap, the last one wins; earlier ones resolve without switching. */
  async changeLocale(locale: Locale): Promise<void> {
    if (!this.config.supportedLocales.includes(locale)) {
      throw new AppError("locale_unsupported", `Locale "${locale}" is not supported.`);
    }

    const change = ++this.changes;
    await this.ready;
    await this.load(locale, [...this.registry.eagerNamespaces(), ...this.ensured]);

    if (change !== this.changes) {
      return;
    }
    await this.i18n.changeLanguage(locale);
    this.syncDocumentLanguage(locale);
  }

  private async initialize(): Promise<void> {
    const {defaultLocale, supportedLocales} = this.config;

    await this.i18n.init({
      lng: defaultLocale,
      fallbackLng: defaultLocale,
      supportedLngs: supportedLocales,
      ns: this.registry.namespaces(),
      defaultNS: false,
      resources: {},
      partialBundledLanguages: true,
      // React already escapes rendered strings.
      interpolation: {escapeValue: false},
      returnNull: false,
    });

    await this.load(defaultLocale, this.registry.eagerNamespaces());
    this.syncDocumentLanguage(defaultLocale);
  }

  /** Loads `namespaces` of `locale` that are neither loaded nor loading; concurrent callers share the work. */
  private async load(locale: Locale, namespaces: readonly string[]): Promise<void> {
    const wanted = Array.from(new Set(namespaces));
    const missing = wanted.filter((namespace) => {
      const key = cacheKey(locale, namespace);
      return !this.loaded.has(key) && !this.loading.has(key);
    });

    if (missing.length > 0) {
      const batch = this.registry.load(locale, missing).then((resources) => {
        for (const [namespace, resource] of Object.entries(resources)) {
          this.i18n.addResourceBundle(locale, namespace, resource, true, true);
        }
        missing.forEach((namespace) => this.loaded.add(cacheKey(locale, namespace)));
      });
      const tracked = batch.finally(() => missing.forEach((namespace) => this.loading.delete(cacheKey(locale, namespace))));
      missing.forEach((namespace) => this.loading.set(cacheKey(locale, namespace), tracked));
    }

    await Promise.all(wanted.map((namespace) => this.loading.get(cacheKey(locale, namespace))));
  }

  private syncDocumentLanguage(locale: Locale): void {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }
}

function cacheKey(locale: Locale, namespace: string): string {
  return `${locale}\u0000${namespace}`;
}

export const LocalizationToken = createToken<Localization>("Localization");
