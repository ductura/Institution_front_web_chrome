// WEB-1908 (P-D8), ED-03 (NF2-P5, P2-2): the one definition of the editor's keyboard shortcuts.
// The one list (Ctrl+/, "?" and the "Prečaci" button), the toolbar's aria-keyshortcuts and the
// palette hints all read it, so a command's shortcut cannot differ between them. A row is here only
// while the editor answers it (e2e shortcut-list.spec.ts presses every row). ED-33 (P2-2) wired the
// sentence and chapter moves and ED-112 the outline key; the comment key (Ctrl+Alt+M) is back with ED-93. Command ids match WEB-6D.
import type { ShortcutListGroup } from "@ductura/ui";

import { DEFAULT_SHORTCUT_SETTINGS, shellShortcutKeys, type ShellShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { commandNamesHr as names } from "./command-names.hr";

export type ShortcutDefinition = {
  id: string;
  group: "writing" | "moving" | "view";
  label: string;
  /** Display keys on Windows/Linux; "Mod" stands for Ctrl (Cmd on a Mac). */
  keys: string;
  /** Macintosh display keys when they differ from `keys` with Mod = Cmd. */
  macKeys?: string;
  /** Needs a work that can be written in; hidden for a locked (read-only) work. */
  writes?: boolean;
  /** Only where the editor's schema holds it (the v4 document); the list leaves it out elsewhere. */
  v4?: boolean;
  /**
   * Opens or switches a part of the app, so it is off when the person switched shortcuts off. Keys that write or edit
   * the text and keyboard navigation (Alt+F10, Shift+F10, Esc) stay, like copy and paste.
   */
  app?: boolean;
};

export const SHORTCUT_GROUP_TITLES = { writing: "Pisanje", moving: "Kretanje i uređivanje", view: "Prikaz" } as const;

export const SHORTCUTS: readonly ShortcutDefinition[] = [
  { id: "undo", group: "writing", label: "Poništi", keys: "Mod+Z", writes: true },
  { id: "redo", group: "writing", label: "Ponovi", keys: "Ctrl+Y", macKeys: "Cmd+Shift+Z", writes: true },
  // ED-OGL-20-RUCNA-KOPIJA (sample: "Ctrl / ⌘ S, Spremi radnu kopiju"): "Ručna kopija" in the work's history
  // (host/editor/work-history/manual-copy.ts); not for a submitted work.
  { id: "manualCopy", group: "writing", label: "Spremi radnu kopiju", keys: "Mod+S", writes: true, app: true },
  { id: "bold", group: "writing", label: names.bold, keys: "Mod+B", writes: true },
  { id: "italic", group: "writing", label: names.italic, keys: "Mod+I", writes: true },
  { id: "underline", group: "writing", label: names.underline, keys: "Mod+U", writes: true, v4: true },
  { id: "pastePlain", group: "writing", label: "Zalijepi kao običan tekst", keys: "Mod+Shift+V", writes: true },
  { id: "citeKey", group: "writing", label: "Navod iz Vaših izvora", keys: "@", writes: true },
  { id: "slashKey", group: "writing", label: "Naredbe u tekstu: /tablica, /slika, /fusnota, /fraza", keys: "/", writes: true },
  { id: "citePage", group: "writing", label: "Stranica u navodu, odmah iza navoda", keys: ":14 pa razmak", writes: true },
  { id: "paragraph", group: "writing", label: "Odlomak", keys: "Mod+Alt+0", writes: true },
  { id: "heading1", group: "writing", label: "Naslov 1", keys: "Mod+Alt+1", writes: true },
  { id: "heading2", group: "writing", label: "Naslov 2", keys: "Mod+Alt+2", writes: true },
  { id: "heading3", group: "writing", label: "Naslov 3", keys: "Mod+Alt+3", writes: true },
  // ED-T2: the list keys of bullet-item.ts and ordered-item.ts, and the link (Mod+K is the palette, so Mod+Shift+K).
  // The numbered item and the link mark are in the v4 document only.
  { id: "bulletList", group: "writing", label: "Popis", keys: "Mod+Shift+8", writes: true },
  { id: "numberedList", group: "writing", label: names.numberedList, keys: "Mod+Shift+7", writes: true, v4: true },
  { id: "quote", group: "writing", label: "Blok-citat", keys: "Mod+Shift+9", writes: true },
  { id: "link", group: "writing", label: "Poveznica na označeni tekst", keys: "Mod+Shift+K", writes: true, v4: true },
  { id: "pageBreak", group: "writing", label: "Prijelom stranice", keys: "Mod+Enter", writes: true, v4: true },
  // The prototype order (toolbar2.js KEYS); Odlomak and Naslov 1 to 3 are app shortcuts the prototype does not list.
  { id: "palette", group: "moving", label: "Naredbe: sve na jednom mjestu", keys: "Mod+K", app: true },
  { id: "find", group: "moving", label: "Traži i zamijeni", keys: "Mod+F", app: true },
  { id: "moveSentence", group: "moving", label: "Premjesti rečenicu", keys: "Alt+↑ ili ↓", writes: true },
  { id: "moveChapter", group: "moving", label: "Premjesti poglavlje", keys: "Alt+Shift+↑ ili ↓", writes: true },
  { id: "comment", group: "moving", label: names.comment, keys: "Mod+Alt+M ili Alt+M", macKeys: "Cmd+Alt+M", writes: true, app: true },
  // ED-KRUG-01: a right click in the text opens the ring; the menu with the comment is on Shift+F10.
  { id: "rightClick", group: "moving", label: "Krug alata uz tekst", keys: "desni klik", writes: true },
  { id: "blockRing", group: "moving", label: "Alati za blok", keys: "Ctrl+Alt+Enter", writes: true },
  { id: "toolbar", group: "moving", label: "Na alatnu traku; strelice lijevo i desno, Esc natrag u tekst", keys: "Alt+F10" },
  // ED-POB-128: after a jump from a reference or from the list of mentions (crossref/jump-trail.ts).
  { id: "jumpBack", group: "moving", label: "Natrag na mjesto prije skoka", keys: "Alt+←", macKeys: "Ctrl+-", app: true },
  { id: "jumpForward", group: "moving", label: "Naprijed na mjesto skoka", keys: "Alt+→", macKeys: "Ctrl+Shift+-", app: true },
  { id: "contextMenu", group: "moving", label: "Izbornik za mjesto na kojem je pokazivač", keys: "Shift+F10", writes: true },
  { id: "focus", group: "view", label: "Način fokusa", keys: "Mod+. ili Alt+F", macKeys: "Cmd+.", app: true },
  // ED-112: the structure rail answers Ctrl+\ (EditorPanelLayout, structure-rail.ts).
  { id: "outline", group: "view", label: "Struktura rada", keys: "Mod+\\", app: true },
  // ED-PANEL-PREKIDAC: the side panel answers Ctrl+Shift+\ (EditorPanelLayout, side-visibility.ts).
  { id: "side-panel", group: "view", label: "Bočni panel", keys: "Mod+Shift+\\", app: true },
  { id: "shortcuts", group: "view", label: "Ovaj popis", keys: "Mod+/ ili ?", app: true },
  // ED-CIJELI (text2.js t2Clean): hides or shows the quiet hints (toolbar/clean-key.ts).
  { id: "cleanText", group: "view", label: "Čisti tekst: sakrij ili prikaži savjete", keys: "Mod+Alt+H", writes: true, app: true },
  // ED-POB-60 (read-aloud/ReadAloudHost.tsx): only while a reading runs or is paused.
  { id: "readPause", group: "view", label: "Čitanje naglas: pauza i nastavak", keys: "Alt+Shift+P", app: true },
  { id: "close", group: "view", label: "Zatvara prozor ili izbornik", keys: "Esc" },
];

export function displayKeys(def: ShortcutDefinition, mac = false): string {
  return mac ? def.macKeys ?? def.keys.replace("Mod", "Cmd") : def.keys.replace("Mod", "Ctrl");
}

// The palette and the list are the shell's two shortcuts: their keys follow its layouts (POST-WEB-PRECACI-EDITOR).
const SHELL_ROWS: Partial<Record<string, "palette" | "shortcutList">> = { palette: "palette", shortcuts: "shortcutList" };

/** The keys of a row that fire under these settings, or null when the row is off. */
function activeKeys(def: ShortcutDefinition, mac: boolean, settings: ShellShortcutSettings): string | null {
  const shell = SHELL_ROWS[def.id];
  if (shell) return shellShortcutKeys(shell, settings, mac);
  return def.app && !settings.enabled ? null : displayKeys(def, mac);
}

/** The first chord of a command, for a hint beside it; undefined when the command has none that fires. */
export function shortcutHint(id: string, settings: ShellShortcutSettings, mac = false): string | undefined {
  const def = SHORTCUTS.find((candidate) => candidate.id === id);
  return def ? activeKeys(def, mac, settings)?.split(" ili ")[0] : undefined;
}

/** The groups for the list: only what fires. A locked work omits the writing shortcuts, and a work before v4 the v4 ones. */
export function shortcutListGroups(editable: boolean, mac = false, v4 = true, underlineAvailable = false,
  settings: ShellShortcutSettings = DEFAULT_SHORTCUT_SETTINGS): ShortcutListGroup[] {
  return (Object.keys(SHORTCUT_GROUP_TITLES) as (keyof typeof SHORTCUT_GROUP_TITLES)[])
    .map((group) => ({
      id: group,
      title: SHORTCUT_GROUP_TITLES[group],
      items: SHORTCUTS.filter((def) => def.group === group && (editable || !def.writes) && (v4 || !def.v4)
        && (def.id !== "underline" || underlineAvailable))
        .flatMap((def) => {
          const keys = activeKeys(def, mac, settings);
          return keys === null ? [] : [{ id: def.id, label: def.label, keys }];
        }),
    }))
    .filter(({ items }) => items.length > 0);
}

/** The value for aria-keyshortcuts of a command ("Control+Z"); undefined when it has none. */
export function ariaKeyShortcuts(id: string, mac = false): string | undefined {
  const def = SHORTCUTS.find((candidate) => candidate.id === id);
  if (!def) return undefined;
  return displayKeys(def, mac).split(" ili ")[0]!.replace("Ctrl", "Control").replace("Cmd", "Meta");
}

/** The list in the shape of the editor's own dialog (title and rows). */
export function shortcutDialogGroups(editable: boolean, mac = false, v4 = true, settings: ShellShortcutSettings = DEFAULT_SHORTCUT_SETTINGS) {
  return shortcutListGroups(editable, mac, v4, false, settings).map(({ title, items }) => ({ title, items: items.map(({ label, keys }) => ({ label, keys })) }));
}

/**
 * The event that asks the page's one shortcut list to open or close. The host that draws the
 * list takes it (preventDefault); when no host does, the editor commands draw the same list.
 */
export const SHORTCUT_LIST_EVENT = "ductura:shortcut-list";

/** Asks the page's shortcut list to toggle; false when no host took it. */
export function requestShortcutList(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(SHORTCUT_LIST_EVENT, { cancelable: true }));
}
