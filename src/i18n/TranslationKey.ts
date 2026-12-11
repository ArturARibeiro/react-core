import type {TypeOptions} from "i18next";

type Resources = TypeOptions["resources"];

/** `items_one` / `items_other` are one key for callers: `items` (with `{count}`). */
type WithoutPluralSuffix<K extends string> =
  K extends `${infer Base}_${"zero" | "one" | "two" | "few" | "many" | "other"}` ? Base : K;

type LeafKeys<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${WithoutPluralSuffix<K>}`
    : LeafKeys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/**
 * Any `"namespace:key"` declared by a module (see each module's `i18n/resources.d.ts`).
 * Used where a key is stored as data, e.g. navigation labels; translate it with `useTranslateKey`.
 */
export type TranslationKey = {
  [Ns in keyof Resources & string]: `${Ns}:${LeafKeys<Resources[Ns]>}`;
}[keyof Resources & string];
