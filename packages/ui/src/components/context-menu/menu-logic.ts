/** Pure rules of the context menu (prototype #pop, INVENTAR more2 "Izbornik na desni klik"). */

export type MenuEntry =
  | { kind: "heading"; label: string }
  | { kind: "item"; id: string; label: string; /** Shortcut or note on the right ("Ctrl+C"). */ hint?: string; /** The hint stands under the label, not on its right. */ stacked?: boolean; disabled?: boolean; /** A destructive item: error colour; the owner puts it last, after a separator. */ danger?: boolean;
      /** A colour to choose: drawn as a square of it (null: a crossed one), side by side with its neighbours; `label` stays its name. */ swatch?: string | null; checked?: boolean }
  /** A thin line between groups (DIZAJN-PRAVILA 3/10: dangerous items sit apart). Not focusable. */
  | { kind: "separator" }
  /** A line of muted explanation (prototype `.pad.muted`). Not an item: it is not focusable, not announced as a menu item and not part of arrow-key movement. */
  | { kind: "note"; label: string };

export type Point = { x: number; y: number };

/** The entries that can take the focus: items that are not disabled. */
export function enabledIndexes(entries: readonly MenuEntry[]): number[] {
  return entries.flatMap((entry, index) => (entry.kind === "item" && !entry.disabled ? [index] : []));
}

/** Arrow keys, Home and End: the entry index to focus, or null for any other key. Wraps; disabled items are skipped. */
export function menuFocusTarget(entries: readonly MenuEntry[], current: number, key: string): number | null {
  const enabled = enabledIndexes(entries);
  if (enabled.length === 0) return null;
  const first = enabled[0] ?? null;
  const last = enabled[enabled.length - 1] ?? null;
  if (key === "Home") return first;
  if (key === "End") return last;
  // Colours stand side by side, so the sideways arrows go along them too.
  const here = entries[current];
  const sideways = here?.kind === "item" && here.swatch !== undefined;
  const forward = key === "ArrowDown" || (sideways && key === "ArrowRight");
  if (!forward && key !== "ArrowUp" && !(sideways && key === "ArrowLeft")) return null;
  const at = enabled.indexOf(current);
  if (at === -1) return forward ? first : last;
  const step = forward ? 1 : -1;
  return enabled[(at + step + enabled.length) % enabled.length] ?? null;
}

/** Right click at the pointer; Shift+F10 or the menu key at the element's own corner. Shift+right click is the browser's own menu. */
export function menuOpensFor(event: { shiftKey: boolean; pointerType?: string }, fromKeyboard: boolean): boolean {
  if (fromKeyboard) return true;
  if (event.shiftKey) return false;
  return event.pointerType === undefined || event.pointerType === "" || event.pointerType === "mouse";
}

/**
 * Keeps the menu fully on screen: flips to the other side of the point, then clamps with a margin. `topInset` is a bar
 * the menu must not cover (the page's own top bar); the top edge never goes above it. A menu taller than the room
 * between the inset and the bottom margin gets `maxHeight` (it scrolls inside itself).
 */
export function placeMenu(
  anchor: Point, size: { width: number; height: number }, viewport: { width: number; height: number }, margin = 8, topInset = 0,
): Point & { maxHeight?: number } {
  const fit = (at: number, length: number, room: number, upperEdge: number) => {
    const start = at + length + margin > room ? at - length : at;
    return Math.max(upperEdge, Math.min(start, room - length - margin));
  };
  const upperEdge = Math.max(margin, topInset);
  const room = viewport.height - margin - upperEdge;
  const placed: Point & { maxHeight?: number } = { x: fit(anchor.x, size.width, viewport.width, margin), y: fit(anchor.y, size.height, viewport.height, upperEdge) };
  if (topInset > 0 && size.height > room) placed.maxHeight = Math.max(0, room);
  return placed;
}

export function isMenuKey(event: { key: string; shiftKey: boolean }): boolean {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}
