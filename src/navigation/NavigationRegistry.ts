import {createToken} from "@zovuh/react-core/di";
import {AppError} from "@zovuh/react-core/error";

import type {NavigationItem} from "./NavigationItem.js";
import type {NavigationSlot} from "./NavigationSlot.js";

/** Read-only view exposed to the UI. */
export interface Navigation {
  items(slot: NavigationSlot): readonly NavigationItem[];
}

export const NavigationToken = createToken<Navigation>("Navigation");

export class NavigationRegistry implements Navigation {
  private readonly itemsList: NavigationItem[] = [];
  private readonly owners = new Map<string, string>();
  private readonly bySlot = new Map<string, readonly NavigationItem[]>();

  add(item: NavigationItem, owner: string): void {
    this.claimIds(item, owner);
    this.itemsList.push(item);
    this.bySlot.clear();
  }

  items(slot: NavigationSlot): readonly NavigationItem[] {
    let items = this.bySlot.get(slot);

    if (!items) {
      items = sortByOrder(this.itemsList.filter((item) => item.slots.includes(slot))).map(withSortedChildren);
      this.bySlot.set(slot, items);
    }

    return items;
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
