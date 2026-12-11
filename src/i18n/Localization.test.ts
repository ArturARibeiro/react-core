import {describe, expect, it, vi} from "vitest";

import {Localization} from "./Localization.js";
import {TranslationRegistry} from "./TranslationRegistry.js";

const config = {defaultLocale: "pt-BR", supportedLocales: ["pt-BR", "en"]};

function registry() {
  const translations = new TranslationRegistry();
  translations.add("shell", {
    "pt-BR": async () => ({default: {menu: {open: "Abrir menu"}, greeting: "Olá, {{name}}"}}),
    en: async () => ({default: {menu: {open: "Open menu"}}}),
  });
  translations.add("feed", {"pt-BR": async () => ({default: {title: "Feed"}})});
  return translations;
}

describe("TranslationRegistry", () => {
  it("rejects a namespace registered twice", () => {
    const translations = registry();
    expect(() => translations.add("feed", {})).toThrow(expect.objectContaining({code: "translations_duplicated"}));
  });

  it("wraps loader failures with the namespace and locale", async () => {
    const translations = new TranslationRegistry();
    translations.add("broken", {"pt-BR": () => Promise.reject(new Error("404"))});

    await expect(translations.load("pt-BR")).rejects.toMatchObject({
      code: "translations_load_failed",
      message: expect.stringContaining('"broken"'),
    });
  });
});

describe("Localization", () => {
  it("preloads every namespace of the default locale and sets <html lang>", async () => {
    const {i18n} = await Localization.create(config, registry());

    expect(i18n.t("shell:menu.open" as never)).toBe("Abrir menu");
    expect(i18n.t("shell:greeting" as never, {name: "Ana"} as never)).toBe("Olá, Ana");
    expect(i18n.t("feed:title" as never)).toBe("Feed");
    expect(document.documentElement.lang).toBe("pt-BR");
  });

  it("changes locale, loading it on demand and falling back to the default", async () => {
    const localization = await Localization.create(config, registry());
    await localization.changeLocale("en");

    expect(localization.locale).toBe("en");
    expect(localization.i18n.t("shell:menu.open" as never)).toBe("Open menu");
    expect(localization.i18n.t("feed:title" as never)).toBe("Feed");
    expect(document.documentElement.lang).toBe("en");
  });

  it("rejects unsupported locales", async () => {
    await expect(
      Localization.create({defaultLocale: "es", supportedLocales: ["pt-BR"]}, registry()),
    ).rejects.toMatchObject({code: "locale_unsupported"});
  });
});

describe("Localization: lazy namespaces", () => {
  function lazyRegistry() {
    const loadEager = vi.fn(async () => ({default: {title: "Feed"}}));
    const loadLazy = vi.fn(async () => ({default: {title: "Admin"}}));
    const loadLazyEn = vi.fn(async () => ({default: {title: "Admin (en)"}}));
    const translations = new TranslationRegistry();
    translations.add("feed", {"pt-BR": loadEager, en: async () => ({default: {title: "Feed (en)"}})});
    translations.add("admin", {"pt-BR": loadLazy, en: loadLazyEn}, {eager: false});
    return {translations, loadEager, loadLazy, loadLazyEn};
  }

  it("does not load lazy namespaces at startup", async () => {
    const {translations, loadEager, loadLazy} = lazyRegistry();
    const {i18n} = await Localization.create(config, translations);

    expect(loadEager).toHaveBeenCalledTimes(1);
    expect(loadLazy).not.toHaveBeenCalled();
    expect(i18n.t("admin:title" as never)).toBe("title");
  });

  it("loads them once through ensureNamespaces, even when called concurrently", async () => {
    const {translations, loadLazy} = lazyRegistry();
    const localization = await Localization.create(config, translations);

    await Promise.all([localization.ensureNamespaces(["admin"]), localization.ensureNamespaces(["admin"])]);
    await localization.ensureNamespaces(["admin"]);

    expect(loadLazy).toHaveBeenCalledTimes(1);
    expect(localization.i18n.t("admin:title" as never)).toBe("Admin");
  });

  it("ignores namespaces nobody registered", async () => {
    const {translations} = lazyRegistry();
    const localization = await Localization.create(config, translations);

    await expect(localization.ensureNamespaces(["nope"])).resolves.toBeUndefined();
  });

  it("carries already requested lazy namespaces over to a new locale", async () => {
    const {translations, loadLazyEn} = lazyRegistry();
    const localization = await Localization.create(config, translations);
    await localization.ensureNamespaces(["admin"]);

    await localization.changeLocale("en");

    expect(loadLazyEn).toHaveBeenCalledTimes(1);
    expect(localization.i18n.t("admin:title" as never)).toBe("Admin (en)");
  });

  it("allows retrying a namespace after a failed load", async () => {
    let attempts = 0;
    const translations = new TranslationRegistry();
    translations.add("flaky", {
      "pt-BR": async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error("network");
        }
        return {default: {title: "ok"}};
      },
    }, {eager: false});
    const localization = await Localization.create(config, translations);

    await expect(localization.ensureNamespaces(["flaky"])).rejects.toMatchObject({code: "translations_load_failed"});
    await localization.ensureNamespaces(["flaky"]);

    expect(localization.i18n.t("flaky:title" as never)).toBe("ok");
  });
});

describe("Localization.changeLocale", () => {
  it("lets the last call win when calls overlap and the earlier one is slower", async () => {
    const translations = new TranslationRegistry();
    let releaseEn!: () => void;
    const enGate = new Promise<void>((resolve) => (releaseEn = resolve));
    translations.add("shell", {
      "pt-BR": async () => ({default: {hi: "Oi"}}),
      en: async () => {
        await enGate;
        return {default: {hi: "Hi"}};
      },
      es: async () => ({default: {hi: "Hola"}}),
    });
    const localization = await Localization.create(
      {defaultLocale: "pt-BR", supportedLocales: ["pt-BR", "en", "es"]},
      translations,
    );

    const first = localization.changeLocale("en"); // slow
    const second = localization.changeLocale("es"); // fast, requested last
    await second;
    releaseEn();
    await first;

    expect(localization.locale).toBe("es");
    expect(document.documentElement.lang).toBe("es");
  });

  it("loads a locale once when two calls ask for it at the same time", async () => {
    const translations = new TranslationRegistry();
    const loadEn = vi.fn(async () => ({default: {hi: "Hi"}}));
    translations.add("shell", {"pt-BR": async () => ({default: {hi: "Oi"}}), en: loadEn});
    const localization = await Localization.create(config, translations);

    await Promise.all([localization.changeLocale("en"), localization.changeLocale("en")]);

    expect(loadEn).toHaveBeenCalledTimes(1);
  });
});

describe("Localization.start", () => {
  it("returns right away and exposes loading through ready", async () => {
    const translations = new TranslationRegistry();
    let release!: () => void;
    translations.add("shell", {
      "pt-BR": async () => {
        await new Promise<void>((resolve) => (release = resolve));
        return {default: {hi: "Oi"}};
      },
    });

    const localization = Localization.start(config, translations);
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    expect(localization.i18n.t("shell:hi" as never)).toBe("hi");

    release();
    await localization.ready;
    expect(localization.i18n.t("shell:hi" as never)).toBe("Oi");
  });
});
