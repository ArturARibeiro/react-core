/**
 * Every permission code the app checks, as keys. Empty here: each module adds
 * the codes it uses from its `permissions.ts`:
 *
 * ```ts
 * export const NewsPermission = {View: "admin.news.view"} as const;
 * declare module "@zovuh/react-core/access/PermissionCatalog" {
 *   interface PermissionCatalog extends Record<PermissionCodesOf<typeof NewsPermission>, true> {}
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- augmented by modules.
export interface PermissionCatalog {}

/** A permission code declared by some module. A typo is a compile error, not a runtime 403. */
export type PermissionCode = keyof PermissionCatalog & string;

/** The codes of a module's permission constants (`{View: "admin.news.view", …}`). */
export type PermissionCodesOf<T extends Record<string, string>> = T[keyof T];
