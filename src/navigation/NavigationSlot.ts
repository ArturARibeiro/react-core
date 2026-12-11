/**
 * Slot names the shell renders. Empty here: the host augments this catalog.
 *
 * ```ts
 * declare module "@zovuh/react-core/navigation/NavigationSlot" {
 *   interface NavigationSlotCatalog {
 *     sidebar: true;
 *   }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- augmented by the host.
export interface NavigationSlotCatalog {}

type DeclaredSlot = keyof NavigationSlotCatalog & string;

/**
 * A navigation slot. Until the catalog is augmented, any string is accepted.
 * After augmentation, only declared slots type-check.
 */
export type NavigationSlot = [DeclaredSlot] extends [never] ? string : DeclaredSlot;
