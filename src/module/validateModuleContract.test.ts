import {describe, expect, it, vi} from "vitest";

import {defineModule} from "./ModuleDefinition.js";
import {validateModuleContract} from "./validateModuleContract.js";

const page = async () => ({Component: () => null});

describe("validateModuleContract", () => {
  it("rejects translations missing the default locale", () => {
    const module = defineModule({
      id: "feed",
      translations: {en: async () => ({default: {title: "Feed"}})},
    });

    expect(() => validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: false})).toThrow(
      expect.objectContaining({code: "translations_locale_missing"}),
    );
  });

  it("rejects root navigation items without slots", () => {
    const module = defineModule({
      id: "feed",
      navigation: [{id: "feed", label: "core:loading", to: "/", slots: []}],
    });

    expect(() => validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: false})).toThrow(
      expect.objectContaining({code: "nav_slot_missing"}),
    );
  });

  it("warns when nav and route access diverge", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const module = defineModule({
      id: "feed",
      routes: [{path: "/feed", lazy: page, access: {permission: "x" as never}}],
      navigation: [{id: "feed", label: "core:loading", to: "/feed", slots: ["sidebar"]}],
    });

    validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: false});

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("nav_access_mismatch"));
    warn.mockRestore();
  });

  it("throws on access mismatch when strict", () => {
    const module = defineModule({
      id: "feed",
      routes: [{path: "/feed", lazy: page, access: {permission: "x" as never}}],
      navigation: [{id: "feed", label: "core:loading", to: "/feed", slots: ["sidebar"]}],
    });

    expect(() => validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: true})).toThrow(
      expect.objectContaining({code: "nav_access_mismatch"}),
    );
  });

  it("matches navigation targets against :param routes when checking access", () => {
    const module = defineModule({
      id: "feed",
      routes: [{path: "/news/:id", lazy: page, access: {permission: "x" as never}}],
      navigation: [{id: "news-42", label: "core:loading", to: "/news/42?tab=1", slots: ["sidebar"]}],
    });

    expect(() => validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: true})).toThrow(
      expect.objectContaining({code: "nav_access_mismatch"}),
    );
  });

  it("accepts a navigation target that agrees with its :param route", () => {
    const module = defineModule({
      id: "feed",
      routes: [{path: "/news/:id", lazy: page}],
      navigation: [{id: "news-42", label: "core:loading", to: "/news/42", slots: ["sidebar"]}],
    });

    expect(() =>
      validateModuleContract([module], {defaultLocale: "pt-BR", strictAccessAlignment: true}),
    ).not.toThrow();
  });
});
