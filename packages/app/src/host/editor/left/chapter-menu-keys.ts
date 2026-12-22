// ED-STRUKTURA: the arrow keys of the chapter's action menu (role="menu"), as a menu is expected to answer them:
// ↑ ↓ move between the enabled actions and wrap, Home and End go to the first and the last. Esc and the focus's
// return to the "⋯" belong to the Popover and ChapterPanel; this only says where the focus goes next.

/** The index of the action the focus goes to, or null when the key is not one of the menu's. `count` counts enabled actions. */
export function menuFocusTarget(key: string, current: number, count: number): number | null {
  if (count <= 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowDown") return current < 0 ? 0 : (current + 1) % count;
  if (key === "ArrowUp") return current < 0 ? count - 1 : (current - 1 + count) % count;
  return null;
}

/** The keydown handler of a `role="menu"` box: moves the focus among its enabled `role="menuitem"` buttons. */
export function onMenuKeyDown(event: { key: string; currentTarget: HTMLElement; preventDefault(): void }): void {
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=\"menuitem\"]:not(:disabled)"));
  const target = menuFocusTarget(event.key, items.indexOf(document.activeElement as HTMLButtonElement), items.length);
  if (target === null) return;
  event.preventDefault();
  items[target]?.focus();
}
