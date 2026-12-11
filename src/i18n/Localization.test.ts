import {describe, expect, it} from "vitest";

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
