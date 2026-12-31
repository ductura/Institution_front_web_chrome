// IDE-S8: the student's own "before I send" list, kept on this device per signed-in person. The list repeats at every
// send; the ticks do not, so they are never stored. It is advice to oneself and never stops the sending.
// The key sits under the left panel's prefix, which sign-out already treats as the person's own note.
export const MAX_ITEMS = 20;
export const MAX_ITEM_LENGTH = 120;

export const keyFor = (owner: string) => `ductura.editor.left.send-checklist.v1:${owner}`;

export type Item = { readonly id: string; readonly text: string };
type Store = Pick<Storage, "getItem" | "setItem">;

/** Throws when storage cannot be read or holds something else: that is not an empty list. */
export function readItems(store: Store, owner: string): Item[] {
  const raw = store.getItem(keyFor(owner));
  if (raw === null) return [];
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows)) throw new Error("not a list");
  return rows.filter((row): row is Item => typeof row?.id === "string" && typeof row?.text === "string").slice(0, MAX_ITEMS);
}

/** Applies `change` to what is stored now, so an item added in another tab is not lost. */
export function changeItems(store: Store, owner: string, change: (items: Item[]) => Item[]): Item[] {
  const next = change(readItems(store, owner)).slice(0, MAX_ITEMS);
  store.setItem(keyFor(owner), JSON.stringify(next));
  return next;
}

export function addItem(items: Item[], text: string, id: string): Item[] {
  const clean = text.trim().slice(0, MAX_ITEM_LENGTH);
  return clean === "" || items.length >= MAX_ITEMS ? items : [...items, { id, text: clean }];
}
