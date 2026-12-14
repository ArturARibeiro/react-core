import {createToken} from "@zovuh/react-core/di";

/** Visual cue on a navigation item (unread count, alert dot, short label). */
export type NavigationBadge =
  | {readonly kind: "count"; readonly count: number}
  | {readonly kind: "dot"}
  | {readonly kind: "label"; readonly label: string};

/**
 * Live badges by navigation item id. The shell reads them; modules (or a host adapter)
 * push updates through `subscribe` / `snapshot`, same pattern as `AccessPolicy`.
 */
export interface NavigationBadgeSource {
  get(itemId: string): NavigationBadge | undefined;
  subscribe(listener: () => void): () => void;
  snapshot(): unknown;
}

export const NavigationBadgeSourceToken = createToken<NavigationBadgeSource>("NavigationBadgeSource");
