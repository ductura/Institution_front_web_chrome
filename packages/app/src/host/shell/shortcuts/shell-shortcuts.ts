// POST-WEB-PRECACI-LOGIKA (Daniel 12. 12. 2026., settings and sounds): the one definition of the shell's shortcuts
// (command palette and search, the list of shortcuts) and the one function that decides whether a key press fires one.
// The list shown to the person is built from the same rows and the same settings, so it never shows a shortcut that
// does not fire and never leaves out one that does (shell-shortcuts.test.ts presses every key to prove it).
// Editor shortcuts are POST-WEB-PRECACI-EDITOR and are not here.
import type { ShortcutListGroup } from "@ductura/ui";

import { shellShortcutsHr } from "./messages.hr";

/** The three personal keys of the contract (settings.personal): shortcuts.enabled, shortcuts.single_key, shortcuts.preset. */
export const SHORTCUT_KEYS = { enabled: "shortcuts.enabled", singleKey: "shortcuts.single_key", preset: "shortcuts.preset" } as const;
export const SHORTCUT_PRESETS = ["standardni", "zamjenski"] as const;
export type ShortcutPreset = (typeof SHORTCUT_PRESETS)[number];
export type ShellShortcutSettings = { readonly enabled: boolean; readonly singleKey: boolean; readonly preset: ShortcutPreset };
export const DEFAULT_SHORTCUT_SETTINGS: ShellShortcutSettings = { enabled: true, singleKey: true, preset: "standardni" };

export function isShortcutPreset(value: unknown): value is ShortcutPreset {
  return SHORTCUT_PRESETS.includes(value as ShortcutPreset);
}

export type ShellShortcutId = "palette" | "shortcutList";

/** One way to press a shortcut. `single` is a key of one character with no modifier (WCAG 2.1.4). */
type Chord =
  | { readonly kind: "mod"; readonly key: string }
  | { readonly kind: "alt"; readonly code: string; readonly key: string }
  | { readonly kind: "single"; readonly key: string };

type Row = { readonly id: ShellShortcutId; readonly label: string; readonly chords: Readonly<Record<ShortcutPreset, readonly Chord[]>> };

// "standardni" is the layout the app has always had. "zamjenski" is for keyboards on which "?" and "/" need Shift or
// AltGr (Croatian layout): the shortcuts are plain Alt chords read by physical key (event.code), no single key left.
const ROWS: readonly Row[] = [
  {
    id: "palette",
    label: shellShortcutsHr.palette,
    chords: { standardni: [{ kind: "mod", key: "k" }], zamjenski: [{ kind: "alt", code: "KeyP", key: "P" }] },
  },
  {
    id: "shortcutList",
    label: shellShortcutsHr.list,
    chords: {
      standardni: [{ kind: "mod", key: "/" }, { kind: "single", key: "?" }],
      zamjenski: [{ kind: "alt", code: "KeyH", key: "H" }],
    },
  },
];

export type ShellKeyEvent = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "isComposing" | "defaultPrevented" | "repeat" | "target">;

const inTextField = (target: EventTarget | null): boolean => {
  const element = target as HTMLElement | null;
  return !!element && (element.isContentEditable === true || /^(input|textarea|select)$/iu.test(element.tagName ?? ""));
};

/** The chords of a row that are on under these settings. */
function activeChords(row: Row, settings: ShellShortcutSettings): readonly Chord[] {
  if (!settings.enabled) return [];
  return row.chords[settings.preset].filter((chord) => chord.kind !== "single" || settings.singleKey);
}

function pressed(chord: Chord, event: ShellKeyEvent): boolean {
  switch (chord.kind) {
    case "mod":
      return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === chord.key;
    case "alt":
      return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === chord.code;
    case "single":
      return !event.ctrlKey && !event.metaKey && !event.altKey && event.key === chord.key && !inTextField(event.target);
  }
}

/** Which shell shortcut this key press fires under these settings, else null. A switched-off shortcut never fires. */
export function shellShortcut(event: ShellKeyEvent, settings: ShellShortcutSettings): ShellShortcutId | null {
  if (event.defaultPrevented || event.isComposing || event.repeat) return null;
  for (const row of ROWS) {
    if (activeChords(row, settings).some((chord) => pressed(chord, event))) return row.id;
  }
  return null;
}

/** "Mod+K" as the person reads it: Ctrl on Windows and Linux, Cmd on a Mac. */
function written(chord: Chord, isMac: boolean): string {
  if (chord.kind === "mod") return `${isMac ? "Cmd" : "Ctrl"}+${chord.key.toUpperCase()}`;
  if (chord.kind === "alt") return `Alt+${chord.key}`;
  return chord.key;
}

/** The keys of a row as the list writes them ("Ctrl+/ ili ?"), or null when the row is off. */
export function shellShortcutKeys(id: ShellShortcutId, settings: ShellShortcutSettings, isMac: boolean): string | null {
  const row = ROWS.find((candidate) => candidate.id === id);
  const chords = row ? activeChords(row, settings) : [];
  return chords.length === 0 ? null : chords.map((chord) => written(chord, isMac)).join(" ili ");
}

/** The list the person sees: only rows that fire now, so it shows the real state. Empty when shortcuts are off. */
export function shellShortcutGroups(settings: ShellShortcutSettings, isMac: boolean): ShortcutListGroup[] {
  const items = ROWS.flatMap((row) => {
    const keys = shellShortcutKeys(row.id, settings, isMac);
    return keys === null ? [] : [{ id: row.id, label: row.label, keys }];
  });
  return items.length === 0 ? [] : [{ id: "shell", title: shellShortcutsHr.group, items }];
}

/** aria-keyshortcuts value of a row ("Control+K Meta+K"); undefined when nothing fires, so a control never promises a key that is off. */
export function ariaKeyshortcuts(id: ShellShortcutId, settings: ShellShortcutSettings): string | undefined {
  const row = ROWS.find((candidate) => candidate.id === id);
  const parts = (row ? activeChords(row, settings) : []).flatMap((chord) => {
    if (chord.kind === "mod") return [`Control+${chord.key.toUpperCase()}`, `Meta+${chord.key.toUpperCase()}`];
    if (chord.kind === "alt") return [`Alt+${chord.key}`];
    return [];
  });
  return parts.length === 0 ? undefined : parts.join(" ");
}
