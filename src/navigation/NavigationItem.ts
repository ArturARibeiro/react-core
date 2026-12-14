import type {AccessRequirement} from "@zovuh/react-core/access";
import type {TranslationKey} from "@zovuh/react-core/i18n";

import type {NavigationBadge} from "./NavigationBadge.js";
import type {NavigationSlot} from "./NavigationSlot.js";

/**
 * A navigation entry contributed by a module. Where it shows up is decided by
 * `slots` (e.g. `"sidebar"`, `"bottom"`). The shell declares the names by
 * augmenting `NavigationSlotCatalog`.
 */
export type NavigationItem = {
  /** Unique across the app. */
  readonly id: string;
  readonly label: TranslationKey;
  readonly to: string;
  /** Icon name understood by the shell's icon set. */
  readonly icon?: string;
  /** Heading the shell groups the item under (e.g. `"organization:menu.group"`). */
  readonly group?: TranslationKey;
  readonly slots: readonly NavigationSlot[];
  /** Hidden when the `AccessPolicy` denies it. Usually mirrors the target route's `access`. */
  readonly access?: AccessRequirement;
  /** Lower comes first; items without order keep registration order, after ordered ones. */
  readonly order?: number;
  /** Static badge; a `NavigationBadgeSource` can override it at render time. */
  readonly badge?: NavigationBadge;
  readonly children?: readonly NavigationItem[];
};
