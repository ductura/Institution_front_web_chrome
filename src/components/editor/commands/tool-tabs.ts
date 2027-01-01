/**
 * SVI-ALATI (Daniel 25 Dec 2026): the tabs of "Svi alati", by what the student wants to do, and under each the headings
 * with their tools in the order a student needs them. Every tool stands in exactly one place; one that is not listed here
 * (an entry only the bar has) falls to the end of the heading its palette group leads to, so none is ever lost.
 */
import type { PaletteGroup } from "./palette-groups";
import { toolKey } from "./tool-key";

export const TOOL_TABS = [
  { id: "sve", label: "Sve" }, { id: "umetni", label: "Umetni" }, { id: "oblikuj", label: "Oblikuj" }, { id: "izvori", label: "Izvori" },
  { id: "provjeri", label: "Provjeri" }, { id: "predaj", label: "Predaj" }, { id: "prikaz", label: "Prikaz" },
] as const;
export type ToolTab = (typeof TOOL_TABS)[number]["id"];
export const ALL_TOOLS: ToolTab = "sve";

type Shelf = { readonly tab: ToolTab; readonly title: string; readonly keys: readonly string[] };

export const TOOL_SHELVES: readonly Shelf[] = [
  { tab: "umetni", title: "Umetni", keys: ["footnote", "table", "image", "xref", "chartBar", "chartLine", "chartScatter", "chartPie", "caption", "imagePlacement", "imageReplace", "tableToText", "openObject", "removeObject", "sample:math", "sample:inline", "sample:chem", "sample:code", "specialChar", "sample:link", "sample:pageBreak", "hole", "sourceHole", "phrase", "dictate", "bar:row:insert"] },
  { tab: "umetni", title: "Dijelovi rada", keys: ["chapter", "sheetToc", "sample:cover", "sample:part", "importFile", "importText"] },
  { tab: "oblikuj", title: "Oblikuj", keys: ["bold", "italic", "underline", "openLink", "sample:strike", "sample:highlight", "sample:sub", "sample:sup", "sample:transform", "caseUp", "caseLow", "caseFirst", "sample:clean", "bar:look", "bar:row:convert", "cut", "undo", "redo"] },
  { tab: "oblikuj", title: "Odlomci i poglavlja", keys: ["sample:style", "bar:row:align", "bar:block", "paragraph", "heading1", "heading2", "heading3", "bulletItem", "numberedList", "quote", "toQuote", "quoteBack", "variantKeep", "variantAsk", "toFootnote", "convert", "toTable", "sample:tables", "sample:unlink", "sample:variant",
    "duplicateBlock", "removeBlock", "sortBlocksUp", "sortBlocksDown", "moveParagraphUp", "moveParagraphDown", "sample:sentenceUp", "sample:sentenceDown", "sample:order", "sample:structure"] },
  { tab: "izvori", title: "Izvori i navodi", keys: ["cite", "newSource", "editCite", "removeCite", "findSource", "sample:importBib", "sample:bibliography", "sample:citationStyle", "tab:sources"] },
  { tab: "provjeri", title: "Provjeri", keys: ["tab:review", "find", "findList", "sample:holes", "bar:row:counter:cntHole", "bar:row:counter:cntSrc", "spellingNext", "spellingToggle", "textHelp", "sample:lekta", "rules", "stats", "bar:phone:words", "sample:shape", "sample:terms", "sample:seams", "sample:outline", "sample:changes", "nextChange", "prevChange", "sample:origin"] },
  { tab: "provjeri", title: "Mentor", keys: ["comment", "bar:row:send", "tab:comments", "bar:row:counter:cntCmt", "nextComment", "prevComment", "sample:plan", "sample:minutes", "sample:visibility", "tab:assistant"] },
  { tab: "predaj", title: "Predaj", keys: ["sample:submit", "sample:rehearsal", "aiDeclaration", "sample:export", "docx", "print", "sample:page", "copy", "tab:work", "defenceSkeleton", "saveCopy"] },
  { tab: "predaj", title: "Verzije rada", keys: ["history", "compare", "replay", "sample:duplicate"] },
  { tab: "prikaz", title: "Prikaz", keys: ["sample:mode:read", "sample:mode:write", "focus", "reading", "outline", "sample:rowParts", "cleanText", "sample:readAloud", "bar:row:view", "jumpBack", "jumpForward", "sample:panels", "customise", "shortcuts", "firstSteps", "bar:row:help"] },
  { tab: "prikaz", title: "Uz pisanje", keys: ["notes", "noteSelf", "sample:bookmark", "bar:row:marks", "stash", "sample:stash", "sample:library", "sample:planner", "timer", "writingStart", "writingEnd"] },
  { tab: "prikaz", title: "Radovi", keys: ["sample:newWork", "sample:works", "sample:facts", "sample:editWork", "sample:role"] },
];

const PLACE = new Map(TOOL_SHELVES.flatMap((shelf, at) => shelf.keys.map((key, k) => [key, { at, k }] as const)));
const AFTER: Readonly<Record<PaletteGroup, string>> = {
  Umetanje: "Umetni", Oblikovanje: "Oblikuj", Pisanje: "Odlomci i poglavlja", Literatura: "Izvori i navodi", Pregled: "Provjeri", "Uz tekst": "Uz pisanje", Rad: "Radovi", Dokument: "Predaj", Pogled: "Prikaz",
};

/** Where a tool stands: the index of its shelf and its place on it. */
export function placeOf(id: string, group: string): { at: number; k: number } {
  const known = PLACE.get(toolKey(id));
  if (known) return known;
  const title = AFTER[group as PaletteGroup] ?? "Prikaz";
  return { at: TOOL_SHELVES.findIndex((shelf) => shelf.title === title), k: Number.MAX_SAFE_INTEGER };
}
