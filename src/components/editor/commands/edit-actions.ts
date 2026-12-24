/**
 * ED-POB-76: one action, two ways. Whatever changes the work can be done on the sheet (right click, the bubble, the
 * button at the cursor, a key, "/" or "@", a click on the thing itself) and in a tool (the palette, which opens the same
 * windows as the toolbar). Both ways run the same command. An action with one way only says why; the test beside this file
 * fails when an action is missing here, names a way that does not exist, or has one way and no reason.
 */
import type { PaletteGroup } from "./palette-groups";

/** A place on the sheet: `menu` right click, `bubble` the selected text, `context` the button at the cursor, `key` a shortcut (shortcut-definitions.ts), `slash` typed "/", `click` on the thing itself. */
export type SheetWay = `${"menu" | "bubble" | "context" | "key" | "slash" | "click"}:${string}`;

export type EditAction = {
  /** Where it is on the sheet; empty: only in the tool. */
  readonly sheet: readonly SheetWay[];
  /** The palette's command; null: only on the sheet. */
  readonly tool: string | null;
  /** Why there is one way only. */
  readonly only?: string;
};

const both = (tool: string, ...sheet: SheetWay[]): EditAction => ({ sheet, tool });
const toolOnly = (tool: string, only: string): EditAction => ({ sheet: [], tool, only });
const sheetOnly = (only: string, ...sheet: SheetWay[]): EditAction => ({ sheet, tool: null, only });

/** Groups whose commands never change the text at a place, so the sheet has no way of its own for them. */
export const NOT_EDITING: Partial<Record<PaletteGroup, string>> = {
  Rad: "tiče se cijelog rada i traži potvrdu",
  Pogled: "mijenja prikaz, ne rad",
  "Uz tekst": "otvara ploču ili pretragu, ne mijenja rad",
  Pregled: "samo čita rad",
  Dokument: "tiče se cijelog rada",
  Literatura: "tiče se cijelog popisa literature",
};

/** Known to the button at the cursor (context-button.ts) but never shown yet: the editor does not report these places. */
export const NOT_SHOWN: Readonly<Record<string, string>> = {
  "object.edit": "ED-POB-77", "object.remove": "ED-POB-77",
};

const NEW_THING = "umeće nešto čega na listu još nema; krug za umetanje je ED-POB-80";
const LATER_TURN = "oblik odlomka na listu dobiva krug „Pretvori u” (ED-POB-99)";
const LOOK = "rijetko oblikovanje; na listu ostaje kratak izbornik";

export const EDIT_ACTIONS: readonly EditAction[] = [
  // The selected text and the place of the cursor.
  both("bold", "bubble:bold", "menu:bold", "key:bold"),
  both("italic", "bubble:italic", "menu:italic", "key:italic"),
  both("underline", "key:underline"),
  both("sample:highlight", "bubble:marker"),
  both("cite", "bubble:cite", "menu:cite", "menu:citeAfter", "context:quote.cite", "key:citeKey"),
  both("stash", "bubble:stash", "menu:stash"),
  both("comment", "bubble:comment", "menu:comment", "key:comment"),
  both("toQuote", "menu:toQuote"),
  both("toFootnote", "menu:toFootnote"),
  both("convert", "menu:convert"),
  toolOnly("toTable", "na listu je ista radnja u izborniku „Pretvori u…”"),
  both("hole", "menu:hole"),
  both("sample:link", "key:link"),
  both("sample:pageBreak", "key:pageBreak"),
  both("undo", "key:undo"),
  both("redo", "key:redo"),
  sheetOnly("traži izvor za rečenicu na kojoj je pokazivač", "menu:findSource"),
  sheetOnly("međuspremnik označenog teksta; naredba „copy” uzima cijeli rad", "menu:cut", "menu:copy", "bubble:clipboard"),
  // The shape of a paragraph.
  both("paragraph", "key:paragraph"),
  both("heading1", "key:heading1"),
  both("heading2", "key:heading2", "context:heading.level2"),
  both("heading3", "key:heading3", "context:heading.level3"),
  both("bulletItem", "key:bulletList", "context:list.leave"),
  both("numberedList", "key:numberedList"),
  toolOnly("quote", LATER_TURN),
  sheetOnly("mijenja navod na kojem je pokazivač: izvor, stranicu ili ga uklanja", "context:citation.open", "context:citation.remove"),
  sheetOnly("vraća citat pod pokazivačem u odlomak", "context:quote.back"),
  both("sample:sentenceUp", "key:moveSentence"),
  both("sample:sentenceDown", "key:moveSentence"),
  both("sample:order", "key:moveChapter", "context:heading.up", "context:heading.down"),
  ...["moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock"].map((id) => toolOnly(id, "na listu dolazi ručka uz blok (ED-POB-77 i 82)")),
  // Things put into the text.
  both("table", "slash:tablica"),
  both("image", "slash:slika"),
  both("footnote", "slash:fusnota"),
  both("xref", "slash:ref", "context:heading.xref"),
  both("phrase", "slash:fraza"),
  both("sample:tables", "click:table"),
  both("sample:variant", "context:variant.keep", "context:variant.ask"),
  ...["newSource", "chapter", "specialChar", "importFile", "sheetToc", "sample:math", "sample:inline", "sample:chem", "sample:code", "sample:part", "sample:cover"].map((id) => toolOnly(id, NEW_THING)),
  // The look of the text.
  ...["caseUp", "caseLow", "caseFirst", "sample:strike", "sample:sub", "sample:sup", "sample:clean", "sample:transform", "sample:unlink"].map((id) => toolOnly(id, LOOK)),
  both("cleanText", "key:cleanText"),
  // Writing tools that work beside the text.
  toolOnly("dictate", "uključuje mikrofon, pa traži izričit izbor"),
  toolOnly("sample:style", "prozor sa svim stilovima i poravnanjem"),
  toolOnly("sample:structure", "prikazuje strukturu cijelog rada"),
  toolOnly("sample:editWork", "naslov i profil čuvaju se izvan editora"),
  toolOnly("sample:bookmark", "oznaka mjesta ne mijenja rad"),
  toolOnly("sample:stash", "osobni isječak upisuje se u prozoru"),
];
