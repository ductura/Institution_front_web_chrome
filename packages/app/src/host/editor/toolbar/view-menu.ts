/**
 * ED-44 (P2-16): the parts of the prototype's "Prikaz" (menu-view) the sheet
 * switch does not cover. "Ljuska" is the app's own light or dark (`data-theme`
 * on `<html>`, kept in this browser by the design v3 theme), so on /rad, which
 * has no side shell and no switch of its own, Prikaz is where it changes.
 */
import { readTheme, saveTheme, type ShellTheme } from "@ductura/ui";

import { toolbarBehaviourHr as hr } from "./messages.hr";

type Item = { id: string; label: string; disabled?: boolean; hint?: string };

const mark = (on: boolean, label: string) => `${on ? "✓ " : ""}${label}`;

/** "Tamna ljuska" and "Svijetla ljuska", the kept one ticked. */
export function shellItems(shell: ShellTheme): Item[] {
  return [
    { id: "shell:dark", label: mark(shell === "dark", hr.viewShellDark) },
    { id: "shell:light", label: mark(shell === "light", hr.viewShellLight) },
  ];
}

/** "Čisti tekst" (prototype t2Clean): hides the quiet hints in the text. Kept in this browser; the page carries it as `data-clean-text` on <html>. */
export const CLEAN_KEY = "ductura.editor.cleanText";
export const CLEAN_ATTR = "data-clean-text";

/**
 * The prototype's "Na zaslonu" items: "Sadržaj na listu" (ED-71: the table of contents on the
 * sheet, ticked while shown), "Struktura rada", "Čisti tekst" and "Prvi redovi" (ED-71: the
 * right panel's Pregled on its Nacrt, prototype `firstLines`).
 */
export function viewItems(clean: boolean, toc = false): Item[] {
  return [
    { id: "viewToc", label: mark(toc, hr.viewToc) },
    { id: "structure", label: hr.viewStructure, hint: "Ctrl+\\" },
    { id: "cleanText", label: mark(clean, hr.viewCleanText), hint: "Ctrl+Alt+H" },
    { id: "viewFirstLines", label: hr.viewFirstLines },
  ];
}

/** ED-99: "Tipografija dok tipkam" (prototype acad.js `acTypo`), ticked while typed „ ” – … are made. */
export function typoItem(on: boolean): Item {
  return { id: "viewTypo", label: mark(on, hr.viewTypo) };
}

/**
 * ED-PRAVOPIS (prototype rich.js `viewItems`, group "Pisanje"): "Pravopis" with its state, ticked while
 * on, and "Sljedeća pravopisna pogreška", disabled while nothing is marked. None without a check on the page.
 */
export function spellingItems(state: { label: string; note: string; checked: boolean; next: { label: string } | null } | null, nextLabel: string): Item[] {
  if (!state) return [];
  return [
    { id: "spellToggle", label: mark(state.checked, `${state.label} (${state.note})`) },
    { id: "spellNext", label: nextLabel, disabled: state.next === null },
  ];
}

export function readClean(root: Pick<HTMLElement, "getAttribute"> | null, storage: () => Pick<Storage, "getItem"> | undefined): boolean {
  const on = root?.getAttribute(CLEAN_ATTR);
  if (on === "on") return true;
  if (on === "off") return false;
  try {
    return storage()?.getItem(CLEAN_KEY) === "on";
  } catch {
    return false;
  }
}

/** Puts "Čisti tekst" on <html> and keeps it; blocked storage keeps it for this page only. */
export function setClean(root: Pick<HTMLElement, "setAttribute">, storage: () => Pick<Storage, "setItem"> | undefined, next: boolean): boolean {
  root.setAttribute(CLEAN_ATTR, next ? "on" : "off");
  try {
    storage()?.setItem(CLEAN_KEY, next ? "on" : "off");
  } catch {
    // Storage blocked: the setting still holds on this page.
  }
  return next;
}

/** The shell's theme on this page: what `<html>` carries, else what the browser keeps. */
export function currentShell(root: Pick<HTMLElement, "getAttribute"> | null, storage: () => Pick<Storage, "getItem"> | undefined): ShellTheme {
  const on = root?.getAttribute("data-theme");
  if (on === "light" || on === "dark") return on;
  try {
    return readTheme(storage());
  } catch {
    return "dark";
  }
}

/** Puts the shell's theme on `<html>` and keeps it; blocked storage keeps it for this page only. */
export function setShell(root: Pick<HTMLElement, "setAttribute">, storage: () => Pick<Storage, "setItem"> | undefined, next: ShellTheme): ShellTheme {
  root.setAttribute("data-theme", next);
  let kept: Pick<Storage, "setItem"> | undefined;
  try {
    kept = storage();
  } catch {
    // Storage blocked: the theme still changes on this page.
  }
  saveTheme(kept, next);
  return next;
}
