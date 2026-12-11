/**
 * Principal kinds known to the host, as keys. Empty here: the app augments this
 * catalog the same way as permissions:
 *
 * ```ts
 * declare module "@zovuh/react-core/access/PrincipalKind" {
 *   interface PrincipalKindCatalog {
 *     user: true;
 *     admin: true;
 *   }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- augmented by the host.
export interface PrincipalKindCatalog {}

/** A principal kind declared by the host. A typo is a compile error once the catalog is augmented. */
export type PrincipalKind = keyof PrincipalKindCatalog & string;
