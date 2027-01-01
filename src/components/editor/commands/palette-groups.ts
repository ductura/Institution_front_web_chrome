/**
 * ED-OGL-3: the palette's groups, in the order of the sample (tools.js palette()): Rad, Pisanje, Umetanje, Oblikovanje,
 * Literatura, Pogled, Uz tekst, Pregled, Dokument (the student's writing state inserts the four after Rad). Each of our commands stands in one of them; what is not
 * listed here keeps the generic group. Chapters and sources keep their own sections (they appear with a query only).
 */
import { SAMPLE_COMMANDS } from "./sample-commands";

export const PALETTE_GROUPS = ["Rad", "Pisanje", "Umetanje", "Oblikovanje", "Literatura", "Pogled", "Uz tekst", "Pregled", "Dokument"] as const;
export type PaletteGroup = (typeof PALETTE_GROUPS)[number];

const IN = (group: PaletteGroup, ids: readonly string[]): [string, PaletteGroup][] => ids.map((id) => [id, group]);

const OURS: Record<string, PaletteGroup> = Object.fromEntries([
  ...IN("Rad", ["history", "replay", "compare", "rules", "importText", "importFile", "aiDeclaration"]),
  ...IN("Pogled", ["focus", "reading", "shortcuts", "firstSteps", "customise", "stats", "tab:review", "tab:work", "outline", "spellingToggle", "spellingNext"]),
  ...IN("Uz tekst", ["find", "findList", "jumpBack", "jumpForward", "comment", "nextComment", "prevComment", "tab:sources", "tab:comments", "tab:assistant", "notes", "timer", "noteSelf", "writingStart", "writingEnd"]),
  ...IN("Pregled", ["nextChange", "prevChange", "textHelp", "defenceSkeleton"]),
  ...IN("Dokument", ["docx", "print", "copy", "sheetToc", "saveCopy"]),
  ...IN("Pisanje", ["paragraph", "heading1", "heading2", "heading3", "chapter", "stash", "dictate", "phrase", "variantKeep", "variantAsk"]),
  ...IN("Umetanje", ["cite", "newSource", "table", "image", "footnote", "xref", "hole", "sourceHole", "specialChar",
    "findSource", "editCite", "removeCite", "chartBar", "chartLine",
    "chartScatter", "chartPie"]),
  ...IN("Oblikovanje", ["undo", "redo", "cut", "bold", "italic", "underline", "bulletItem", "numberedList", "quote", "toQuote", "toFootnote", "convert", "toTable", "cleanText",
    "sortBlocksUp", "sortBlocksDown", "moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock", "caseUp", "caseLow", "caseFirst",
    "quoteBack", "openLink", "openObject", "removeObject", "caption", "imagePlacement", "imageReplace", "tableToText"]),
]);

/** A command the sample has stands in the sample's group (first one, where it lists it twice); our own extras keep the group above. */
export const COMMAND_GROUP: Readonly<Record<string, PaletteGroup>> = (() => {
  const map = { ...OURS };
  const seen = new Set<string>();
  for (const entry of SAMPLE_COMMANDS) {
    if (!entry.ours || seen.has(entry.ours)) continue;
    seen.add(entry.ours);
    map[entry.ours] = entry.group;
  }
  return map;
})();

/** The group of a command by id, or the fallback when the sample has no place for it. */
export function groupOf(id: string, fallback: string): string {
  return COMMAND_GROUP[id] ?? fallback;
}
