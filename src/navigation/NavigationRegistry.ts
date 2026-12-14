import {createToken} from "@zovuh/react-core/di";
import {AppError} from "@zovuh/react-core/error";

import type {NavigationItem} from "./NavigationItem.js";
import type {NavigationSlot} from "./NavigationSlot.js";

/** Read-only view exposed to the UI. */
export interface Navigation {
  items(slot: NavigationSlot): readonly NavigationItem[];
  /** Notifies when contributed items change (e.g. a lazy module loaded). */
  subscribe(listener: () => void): () => void;
  /** Changes whenever `items()` may return a different list. */
  snapshot(): unknown;
}

export const NavigationToken = createToken<Navigation>("Navigation");

export class NavigationRegistry implements Navigation {
  private readonly itemsList: NavigationItem[] = [];
  private readonly owners = new Map<string, string>();
  private readonly bySlot = new Map<string, readonly NavigationItem[]>();
  private readonly listeners = new Set<() => void>();
  private version = 0;

  add(item: NavigationItem, owner: string): void {
    this.claimIds(item, owner);
    this.itemsList.push(item);
    this.bySlot.clear();
    this.bump();
  }

  /**
   * Adds `item` unless this owner already claimed its id (lazy module stubs). A different
   * owner still throws `navigation_duplicated`.
   */
  addUnlessOwned(item: NavigationItem, owner: string): void {
    if (this.owners.get(item.id) === owner) {
      item.children?.forEach((child) => this.addUnlessOwned(child, owner));
      return;
    }
    this.add(item, owner);
  }

  has(id: string): boolean {
    return this.owners.has(id);
  }

  items(slot: NavigationSlot): readonly NavigationItem[] {
    let items = this.bySlot.get(slot);

    if (!items) {
      items = sortByOrder(this.itemsList.filter((item) => item.slots.includes(slot))).map(withSortedChildren);
      this.bySlot.set(slot, items);
    }

    return items;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): unknown {
    return this.version;
  }

  /** Slot names that have at least one item. */
  slots(): readonly NavigationSlot[] {
    const names = new Set<NavigationSlot>();
    for (const item of this.itemsList) {
      item.slots.forEach((slot) => names.add(slot));
    }
    return Array.from(names).sort();
  }

  /** Flat list of items with owning module id, for diagnostics. */
  inspectEntries(): readonly {
    readonly id: string;
    readonly to: string;
    readonly slots: readonly string[];
    readonly owner: string;
  }[] {
    const result: {id: string; to: string; slots: readonly string[]; owner: string}[] = [];
    const visit = (item: NavigationItem) => {
      const owner = this.owners.get(item.id) ?? "unknown";
      result.push({id: item.id, to: item.to, slots: item.slots, owner});
      item.children?.forEach(visit);
    };
    this.itemsList.forEach(visit);
    return result;
  }

  private bump(): void {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  private claimIds(item: NavigationItem, owner: string): void {
    const existing = this.owners.get(item.id);

    if (existing) {
      throw new AppError(
        "navigation_duplicated",
        `Navigation item "${item.id}" is registered by both "${existing}" and "${owner}".`,
      );
    }

    this.owners.set(item.id, owner);
    item.children?.forEach((child) => this.claimIds(child, owner));
  }
}

function sortByOrder(items: readonly NavigationItem[]): NavigationItem[] {
  return [...items].sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
}

/** Children follow `order` like root items do. Items are copied only when something has to move. */
function withSortedChildren(item: NavigationItem): NavigationItem {
  if (!item.children || item.children.length === 0) {
    return item;
  }
  const children = sortByOrder(item.children).map(withSortedChildren);
  const unchanged = children.every((child, index) => child === item.children?.[index]);
  return unchanged ? item : {...item, children};
}
