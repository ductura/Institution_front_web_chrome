/**
 * ED-PANEL-PREKIDAC: whether the structure (left) and the side panel (right) stand as columns on a wide
 * window. The two mirrored buttons at the header's ends and their keys (Ctrl+\ left, Ctrl+Shift+\ right)
 * change it; the browser keeps the choice, so the work opens as the student left it. On a narrow window
 * the same buttons open the drawers instead and this choice is not touched.
 */

import { editorShortcutsOn } from "../commands/shortcut-settings";

export type SideVisibility = { readonly rail: boolean; readonly panel: boolean };

export const DEFAULT_VISIBILITY: SideVisibility = { rail: true, panel: true };
export const VISIBILITY_KEY = "ductura.editor.sides.v1";

/**
 * The browser's storage, reached only when it is used: a browser that blocks storage throws a SecurityError
 * already on `localStorage`, so the lookup has to happen inside the callers' guard, not in a default argument.
 */
const browserStorage: Pick<Storage, "getItem" | "setItem"> = {
  getItem: (key) => globalThis.localStorage.getItem(key),
  setItem: (key, value) => globalThis.localStorage.setItem(key, value),
};

/** Absence is distinct from a decision to show the panel, including for a rail-only preference. */
export function sideChoices(storage: Pick<Storage, "getItem"> = browserStorage): Partial<SideVisibility> {
  try {
    const raw = storage.getItem(VISIBILITY_KEY);
    if (!raw) return {};
    const value = JSON.parse(raw) as Partial<Record<keyof SideVisibility, unknown>>;
    return {
      ...(typeof value.rail === "boolean" ? { rail: value.rail } : {}),
      ...(typeof value.panel === "boolean" ? { panel: value.panel } : {}),
    };
  } catch {
    return {};
  }
}

export function readVisibility(storage?: Pick<Storage, "getItem">): SideVisibility {
  return { ...DEFAULT_VISIBILITY, ...sideChoices(storage) };
}

/** Keeps the choice; false when the browser would not. */
export function writeVisibility(value: Partial<SideVisibility>, storage: Pick<Storage, "setItem"> | undefined = browserStorage): boolean {
  try {
    storage?.setItem(VISIBILITY_KEY, JSON.stringify(value));
    return storage !== undefined;
  } catch {
    return false;
  }
}

type Key = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "isComposing" | "repeat">
  & Partial<Pick<KeyboardEvent, "getModifierState">>;

/**
 * Whether a key shows or hides the side panel: Ctrl+Shift+\ (Cmd+Shift+\ on a Mac), the structure's
 * Ctrl+\ with Shift. With Shift an English keyboard reports "|"; the key where it has "\" ("Ž" on a
 * Croatian one) counts by its code. NAR-6: leave Ctrl+Alt to typing with AltGr on Windows.
 * Keys someone else took, IME composition, a held key and a key while a modal dialog is open stay with their owner.
 */
export function togglesPanel(event: Key, modalOpen: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || modalOpen || !editorShortcutsOn()) return false;
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return false;
  if (event.key === "Dead" || event.getModifierState?.("AltGraph")) return false;
  if (event.ctrlKey && event.altKey) return false;
  return event.key === "\\" || event.key === "|" || (!event.altKey && event.code === "Backslash");
}
