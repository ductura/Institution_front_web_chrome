// NAR-10: after the third click with the mouse on a tool that has a key, its key is suggested, once per tool.
// Kept in the browser only; nothing about the work or the student is stored.
const KEY = "ductura.shortcut-tips";
const AFTER = 3;

type Kept = { off?: boolean; clicks?: Record<string, number> };
type Store = Pick<Storage, "getItem" | "setItem">;

function read(store: Store): Kept {
  try {
    const kept: unknown = JSON.parse(store.getItem(KEY) ?? "{}");
    return typeof kept === "object" && kept !== null ? kept : {};
  } catch {
    return {};
  }
}

function write(store: Store, kept: Kept): boolean {
  try {
    store.setItem(KEY, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}

/** Counts a click on the tool; true on the one click that should show the tip. Without storage there is no tip. */
export function countClick(store: Store, tool: string): boolean {
  const kept = read(store);
  const count = kept.clicks?.[tool] ?? 0;
  if (kept.off || count >= AFTER) return false;
  return write(store, { ...kept, clicks: { ...kept.clicks, [tool]: count + 1 } }) && count + 1 === AFTER;
}

export function turnTipsOff(store: Store): void {
  write(store, { ...read(store), off: true });
}

/** `aria-keyshortcuts` as a person reads it: "Control+Alt+M Meta+Alt+M" -> "Ctrl+Alt+M". */
export function keysToRead(ariaKeys: string, mac: boolean): string {
  const all = ariaKeys.split(" ");
  const own = all.find((k) => k.startsWith("Meta+") === mac) ?? all[0]!;
  return own.replace("Control", "Ctrl").replace("Meta", "⌘");
}
