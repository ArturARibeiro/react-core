import {useCallback} from "react";
import {useTranslation} from "react-i18next";

import type {TranslationKey} from "@zovuh/react-core/i18n";

/**
 * Translates a key held as data (`TranslationKey`, e.g. a navigation label).
 * `TranslationKey` is already checked against the resources; i18next's own
 * overloads cannot take a union of every namespace's keys, hence the cast here.
 */
export function useTranslateKey(): (key: TranslationKey, options?: Record<string, unknown>) => string {
  const {t} = useTranslation();
  return useCallback((key, options) => String(t(key as never, options as never)), [t]);
}
