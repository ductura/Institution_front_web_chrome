// NAR-8: one entry per command, so that every surface takes its name, key and rule of use from one place.
// First group: what moves the selected text. The other groups follow one PR at a time.
import { commandNamesHr as names } from "./command-names.hr";

export type CommandId = "toQuote" | "toFootnote" | "stash" | "cut";
export type CommandPlace = "palette" | "context";

/** What the host knows about the spot: `footnote` false means none can stand there, `quote` true that it already is one. */
export type CommandSpot = { editable: boolean; selected: boolean; quote: boolean; footnote: boolean };

export type RegisteredCommand = {
  id: CommandId;
  name: string;
  /** The keys as they are written on this kind of keyboard. */
  keys?: (mac: boolean) => string;
  places: readonly CommandPlace[];
  usable: (spot: CommandSpot) => boolean;
};

const BOTH: readonly CommandPlace[] = ["palette", "context"];
const onSelection = (spot: CommandSpot) => spot.editable && spot.selected;

export const COMMANDS: Record<CommandId, RegisteredCommand> = {
  toQuote: { id: "toQuote", name: names.toQuote, places: BOTH, usable: (spot) => onSelection(spot) && !spot.quote },
  toFootnote: { id: "toFootnote", name: names.toFootnote, places: BOTH, usable: (spot) => onSelection(spot) && spot.footnote },
  stash: { id: "stash", name: names.stash, places: BOTH, usable: onSelection },
  cut: { id: "cut", name: names.cut, keys: (mac) => mac ? "Cmd+X" : "Ctrl+X", places: BOTH, usable: onSelection },
};

export type MarkId = "bold" | "italic" | "underline";

const mark = (id: MarkId, letter: string) => ({ name: names[id], keys: (mac: boolean) => `${mac ? "Cmd" : "Ctrl"}+${letter}` });

/** The marks of the selected text; each surface takes the name and the keys from here. */
export const MARK_COMMANDS = { bold: mark("bold", "B"), italic: mark("italic", "I"), underline: mark("underline", "U") } as const;

/** A command that changes the kind of the block. `tool` is its id in the palette and in All tools, `slash` what is typed after "/". */
export type BlockCommand = { tool: keyof typeof names; name: string; slash: string };

const block = (tool: keyof typeof names, slash: string): BlockCommand => ({ tool, name: names[tool], slash });

export const BLOCK_COMMANDS: readonly BlockCommand[] = [
  block("paragraph", "tekst"), block("heading1", "naslov"), block("heading2", "poglavlje"), block("heading3", "potpoglavlje"),
  block("quote", "citat"), block("bulletItem", "popis"), block("numberedList", "numerirano"),
];

/** An insert or a view offered both behind "/" and in "Svi alati"; `tool` is its id there, without "sample:". */
export type InsertCommand = { tool: keyof typeof names; name: string; slash: string };

const insert = (tool: keyof typeof names, slash: string): InsertCommand => ({ tool, name: names[tool], slash });

export const INSERT_COMMANDS: readonly InsertCommand[] = [
  insert("cite", "navod"), insert("table", "tablica"), insert("image", "slika"), insert("footnote", "fusnota"),
  insert("xref", "ref"), insert("compare", "predaje"), insert("link", "poveznica"), insert("math", "formula"), insert("inline", "uretku"),
  insert("chem", "kemija"), insert("code", "kôd"), insert("pageBreak", "prijelom"), insert("part", "dijelovi"),
  insert("cover", "naslovnica"),
];
