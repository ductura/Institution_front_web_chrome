"use client";

import { useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from "react";

import { useReturnState } from "../../shared/return-state";

/** Under this width the chosen item opens in the list, below its own row. */
const NARROW = "(max-width: 899.98px)";
function listenNarrow(notify: () => void) {
  const media = window.matchMedia?.(NARROW);
  media?.addEventListener?.("change", notify);
  return () => media?.removeEventListener?.("change", notify);
}

/** A list with one chosen item, as on "Moji zadaci": arrows move the choice, and Back brings the same item again. */
export function useChoice({ field, ids, suggested, rowId }: {
  readonly field: string;
  readonly ids: readonly string[];
  /** What the page opens on; undefined while it cannot tell yet. */
  readonly suggested: string | undefined;
  readonly rowId: (id: string) => string;
}) {
  // Undefined: the page chooses; null: on a phone the student closed the open item.
  const [picked, setPicked] = useReturnState<string | null | undefined>(field, undefined);
  const narrow = useSyncExternalStore(listenNarrow, () => window.matchMedia?.(NARROW).matches ?? false, () => false);
  const focus = useRef<{ id: string; scroll: boolean } | null>(null);
  const chosen = picked && ids.includes(picked) ? picked : picked === null && narrow ? undefined : suggested;
  useEffect(() => {
    const target = focus.current;
    if (target === null) return;
    focus.current = null;
    const row = document.getElementById(rowId(target.id));
    row?.focus({ preventScroll: true });
    if (target.scroll) row?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  });
  const pick = (id: string, from: "row" | "keys" = "row") => {
    const close = narrow && from === "row" && chosen === id;
    setPicked(close ? null : id);
    focus.current = { id, scroll: narrow && !close };
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const at = ids.findIndex((id) => rowId(id) === (event.target as HTMLElement).id);
    if (at < 0) return;
    event.preventDefault();
    const next = ids[at + (event.key === "ArrowDown" ? 1 : -1)];
    if (next === undefined) return;
    if (narrow) document.getElementById(rowId(next))?.focus();
    else pick(next, "keys");
  };
  return { chosen, narrow, pick, onKeyDown };
}
