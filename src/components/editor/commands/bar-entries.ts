/**
 * What the tool row offers "Svi alati" (more-entries.ts) stands where the sample lists it, once. An entry that is the same
 * command as one of the palette's gives way to it; where the palette's own cannot run just now (Indeks and Komentiraj wait
 * for a selection), the entry keeps the palette's name and place and runs through the row. The rest are ours alone: each
 * stands in one of the sample's groups, never in a group of its own.
 */
import type { MoreEntry } from "../../../../packages/app/src/host/editor/toolbar/more-entries";
import type { ToolCommand } from "./all-tools-logic";
import { sampleTitle } from "./command-glyphs";
import type { PaletteGroup } from "./palette-groups";

type Action = ToolCommand & { run?: () => void };

/** The phone's own entries are offered as `phone:<id>` (ToolbarBehaviour readMore). */
const onPhone = <T>(entries: Readonly<Record<string, T>>): Record<string, T> =>
  Object.fromEntries(Object.entries(entries).map(([id, value]) => [`phone:${id}`, value]));

/** The palette command that is the same as an entry of the row, by the row's id. */
export const SAME: Readonly<Record<string, string>> = {
  undo: "undo", redo: "redo", bold: "bold", italic: "italic", underline: "underline", bulletList: "bulletItem", numberedList: "numberedList",
  quote: "quote", strike: "sample:strike", sub: "sample:sub", sup: "sample:sup", clean: "sample:clean", marker: "sample:highlight",
  "row:cite": "cite", "row:footnote": "footnote", "row:table": "table", "row:char": "specialChar", "row:comment": "comment", "row:hole": "hole", "row:find": "find", "row:focus": "focus", "row:export": "sample:export",
  ...onPhone({ lekta: "sample:lekta", "reading-view": "sample:mode:read", "self-note": "noteSelf" }),
  "reading-settings": "reading", customise: "customise",
};

/** Where an entry of the row stands when the palette has no such command. */
export const GROUP: Readonly<Record<string, PaletteGroup>> = {
  undo: "Oblikovanje", redo: "Oblikovanje", bold: "Oblikovanje", italic: "Oblikovanje", underline: "Oblikovanje", strike: "Oblikovanje",
  sub: "Oblikovanje", sup: "Oblikovanje", clean: "Oblikovanje", look: "Oblikovanje", marker: "Oblikovanje", bulletList: "Oblikovanje", numberedList: "Oblikovanje",
  quote: "Oblikovanje", block: "Pisanje", "row:marks": "Pisanje", "row:convert": "Oblikovanje", "row:insert": "Umetanje", "row:cite": "Umetanje",
  "row:hole": "Umetanje", "row:footnote": "Umetanje", "row:table": "Umetanje", "row:char": "Umetanje", "row:align": "Oblikovanje", "row:comment": "Uz tekst", "row:find": "Uz tekst", "row:send": "Rad", "row:export": "Rad",
  "row:counter:cntHole": "Uz tekst", "row:counter:cntCmt": "Uz tekst", "row:counter:cntSrc": "Uz tekst",
  ...onPhone<PaletteGroup>({ lekta: "Rad", words: "Rad", "self-note": "Uz tekst" }),
};

/** The sample's group of an entry of the row; Pogled (the sample's place for the editor's own settings) when none fits better. */
export const barGroup = (id: string): PaletteGroup => GROUP[id] ?? "Pogled";

const named = (label: string) => label.toLocaleLowerCase("hr");

/** The palette's commands with the row's entries merged in. `paletteName` is the row's button that opens this very window. */
export function withBarEntries(own: readonly Action[], bar: readonly MoreEntry[], paletteName: string): Action[] {
  const actions = [...own];
  const extras: Action[] = [];
  for (const entry of bar) {
    if (named(entry.label) === named(paletteName)) continue;
    const run = () => { setTimeout(entry.run, 0); };
    const same = SAME[entry.id];
    const at = actions.findIndex((action) => !action.searchOnly && (action.id === same || named(action.label) === named(entry.label)
      || named(sampleTitle(action.id, action.label)) === named(entry.label)));
    const twin = actions[at];
    if (!twin) {
      extras.push({ id: `bar:${entry.id}`, label: entry.label, hint: entry.hint, disabled: entry.disabled, group: barGroup(entry.id), run });
    } else {
      // The row's own name stays a word to search by ("Izvezi" finds "Izvoz rada"); the list shows the palette's.
      const also = `${twin.also ?? ""} ${entry.label}`.trim();
      actions[at] = twin.disabled && !entry.disabled ? { ...twin, also, hint: entry.hint, disabled: false, run } : { ...twin, also };
    }
  }
  return [...actions, ...extras];
}
