"use client";

// REP-3: the bookmarks of the replay. They live in memory for this page only (nothing is saved); the B key and the panel's
// button use the same `toggle`.
import { useMemo, useState } from "react";

import { withBookmark, withoutBookmark } from "./panel-model";

export type Bookmarks = {
  items: readonly number[];
  has: (n: number) => boolean;
  add: (n: number) => void;
  remove: (n: number) => void;
  /** Adds change `n` or, when it is marked already, removes it. Change numbers start at 1; others are ignored. */
  toggle: (n: number) => void;
};

export function useBookmarks(): Bookmarks {
  const [items, setItems] = useState<readonly number[]>([]);
  return useMemo(() => ({
    items,
    has: (n) => items.includes(n),
    add: (n) => setItems((list) => withBookmark(list, n)),
    remove: (n) => setItems((list) => withoutBookmark(list, n)),
    toggle: (n) => setItems((list) => (list.includes(n) ? withoutBookmark(list, n) : withBookmark(list, n))),
  }), [items]);
}
