/**
 * ED-POB-76: one action, two ways. Whatever changes the work can be done on the sheet (right click, the bubble, the
 * button at the cursor, a key, "/" or "@", a click on the thing itself) and in a tool (the palette, which also lists the
 * tool row's entries). The test beside this file fails when an action is missing here, names a way or a command that does
 * not exist, or has one way and no reason. Two ways are proved to run one command: `pressed` (the test presses the key
 * and runs the command) or `same` (the lines of code where each way calls it). A known shortfall is a `gap`.
 */
import { TOOL_SHELVES, placeOf } from "./tool-tabs";
import { sampleTitle } from "./command-glyphs";
import type { PaletteGroup } from "./palette-groups";

/** A place on the sheet: `menu` right click on text, `object` right click on a table, picture or citation, `bubble` the selected text, `context` the button at the cursor, `key` a shortcut (shortcut-definitions.ts), `slash` typed "/", `at` typed "@", `click` on the thing itself. */
export type SheetWay = `${"menu" | "object" | "bubble" | "context" | "key" | "slash" | "at" | "click"}:${string}`;

/** A file (from the repository's root) and the code in it that calls the command. */
export type Proof = readonly [file: string, code: string];

export type EditAction = {
  /** Where it is on the sheet; empty: only in the tool. */
  readonly sheet: readonly SheetWay[];
  /** The palette's command, or `bar:<id>` for an entry only the tool row has; null: only on the sheet. */
  readonly tool: string | null;
  /** Why one way is all there should be. */
  readonly only?: string;
  /** The way that is missing, or how the two ways differ: still to be done. */
  readonly gap?: string;
  /** Where each way calls the one command. */
  readonly same?: readonly Proof[];
  /** The test presses the key and runs the command, and the text comes out the same. */
  readonly pressed?: true;
};

/** The tool's place as the palette names it, e.g. "Umetni, Slika". */
export const toolPlace = ({ id, label, group }: { id: string; label: string; group: PaletteGroup }): string =>
  `${TOOL_SHELVES[placeOf(id, group).at]!.title}, ${sampleTitle(id, label)}`;

const both = (tool: string, same: readonly Proof[], ...sheet: SheetWay[]): EditAction => ({ sheet, tool, same });
const pressed = (tool: string, key: SheetWay, same: readonly Proof[] = [], ...sheet: SheetWay[]): EditAction => ({ sheet: [key, ...sheet], tool, same, pressed: true });
const toolOnly = (tool: string, only: string): EditAction => ({ sheet: [], tool, only });
const toolGap = (tool: string, gap: string): EditAction => ({ sheet: [], tool, gap });
const sheetOnly = (only: string, ...sheet: SheetWay[]): EditAction => ({ sheet, tool: null, only });
const sheetGap = (gap: string, ...sheet: SheetWay[]): EditAction => ({ sheet, tool: null, gap });

/** Groups whose commands never change the text at a place, so the sheet has no way of its own for them. */
export const NOT_EDITING: Partial<Record<PaletteGroup, string>> = {
  Rad: "tiče se cijelog rada i traži potvrdu",
  Pogled: "mijenja prikaz, ne rad",
  "Uz tekst": "otvara ploču ili pretragu, ne mijenja rad",
  Pregled: "samo čita rad",
  Dokument: "tiče se cijelog rada",
  Literatura: "tiče se cijelog popisa literature",
};

/** Entries of the tool row that open a list; the actions in the list stand here on their own. */
export const BAR_MENUS: Readonly<Record<string, string>> = {
  block: "izbor odlomka ili naslova", "row:marks": "izbornik oblikovanja", "row:convert": "izbornik pretvaranja", "row:insert": "izbornik umetanja",
};

const APP = "packages/app/src/host/editor/";
const PALETTE = "src/components/editor/commands/palette.ts";
const TOOLBAR = `${APP}toolbar/StudentToolbar.tsx`;
const SELECTION = `${APP}selection-bubble/selection-actions.ts`;
const BUBBLE = `${APP}selection-bubble/SelectionBubbleHost.tsx`;
const CORE = "packages/editor-core/src/outline/";

/** Two ways that call the same line in two places. */
const call = (code: string, ...files: string[]): Proof[] => files.map((file) => [file, code]);
/** The palette asks the right click's runner for the action (selection-action-event.ts). */
const asked = (id: string): Proof[] => [[PALETTE, `requestSelectionAction("${id}")`], [`${APP}selection-bubble/TextMenu.tsx`, "const run = useSelectionActions("]];

const NO_INSERT = "na listu nema puta za umetanje; krug za umetanje je ED-POB-80";
const NO_BLOCK_HANDLE = "na listu nema puta; dolazi ručka uz blok (ED-POB-77 i 82)";
const NO_LOOK = "na listu nema puta: ni desni klik ni oblačić ne nude ovo oblikovanje";
const NO_OBJECT_TOOL = "u alatu nema naredbe za ovu radnju nad predmetom";

export const EDIT_ACTIONS: readonly EditAction[] = [
  // The selected text and the place of the cursor.
  pressed("bold", "key:bold", call("toggleBold().run()", SELECTION), "bubble:bold", "menu:bold"),
  pressed("italic", "key:italic", call("toggleItalic().run()", SELECTION), "bubble:italic", "menu:italic"),
  both("underline", call('toggleMark("underline")', PALETTE, `${APP}toolbar/underline-tool.ts`), "key:underline"),
  both("sample:highlight", [[TOOLBAR, 'setMark("highlight", { color })'], [BUBBLE, "chain.setHighlight(value)"]], "bubble:marker"),
  both("cite", [[PALETTE, 'insertSourceAction(editor, "cite")'], [`${APP}sources-mention/new-source-request.ts`, "requestCiteAtCaret(editor, target)"], [SELECTION, "requestCiteAtCaret(editor)"], [TOOLBAR, 'insertSourceAction(editor, "cite")']],
    "bubble:cite", "menu:cite", "menu:citeAfter", "context:quote.cite", "key:citeKey"),
  both("newSource", [[`${APP}sources-mention/SourcesMention.tsx`, "addSource: (author: string) => setQuick({ author })"], [`${APP}sources-mention/SourcesMention.tsx`, 'setQuick({ author: "", ...(identifier'], ["src/components/editor/triggers/items.ts", "actions.addSource?.("]], "at:add"),
  both("stash", asked("stash"), "bubble:stash", "menu:stash"),
  both("comment", call('askComment("")', PALETTE, SELECTION), "bubble:comment", "menu:comment", "key:comment"),
  both("toQuote", asked("toQuote"), "menu:toQuote"),
  both("toFootnote", asked("toFootnote"), "menu:toFootnote"),
  both("convert", asked("convert"), "menu:convert"),
  both("toTable", [...asked("toTable"), [SELECTION, 'askToConvert(editor, "table")'], [SELECTION, "askToConvert(editor);"]], "menu:convert"),
  both("hole", call("insertHole(editor)", PALETTE, SELECTION), "menu:hole"),
  both("sample:link", [[TOOLBAR, "link: { run: () => { if (editor) startLink(editor); }"], [TOOLBAR, "listenLinkKey(editor, () => startLink(editor))"]], "key:link"),
  both("sample:unlink", [[PALETTE, "removeLink(editor)"], [BUBBLE, 'a === "removeLink") removeLink(editor)']], "bubble:removeLink"),
  both("sample:pageBreak", [[TOOLBAR, 'pageBreak: { run: () => blocks.run("pageBreak")'], [TOOLBAR, 'useEffectEvent(() => { blocks.run("pageBreak"); })']], "key:pageBreak"),
  pressed("undo", "key:undo"),
  pressed("redo", "key:redo"),
  sheetGap("u alatu nema traženja izvora za rečenicu na kojoj je pokazivač", "menu:findSource"),
  sheetOnly("međuspremnik označenog teksta; naredba „copy” uzima cijeli rad", "menu:cut", "menu:copy", "bubble:clipboard"),
  sheetOnly("lijepljenje ide samo iz međuspremnika uređaja", "key:pastePlain"),
  sheetOnly("dopisuje stranicu dok se piše, odmah iza navoda", "key:citePage"),
  sheetOnly("otvara popis naredbi u tekstu, sam ništa ne mijenja", "key:slashKey"),
  sheetOnly("otvara izbornik na mjestu, sam ništa ne mijenja", "key:rightClick", "key:contextMenu"),
  sheetGap("u alatu nema naredbe za spremanje radne kopije", "key:manualCopy"),
  sheetGap("u alatu nema naredbe za otvaranje poveznice", "bubble:openLink"),
  // The shape of a paragraph.
  pressed("paragraph", "key:paragraph"),
  pressed("heading1", "key:heading1"),
  pressed("heading2", "key:heading2", call('commands.setBlock("heading2")', TOOLBAR), "context:heading.level2", "bubble:heading.level2"),
  pressed("heading3", "key:heading3", call('commands.setBlock("heading3")', TOOLBAR), "context:heading.level3", "bubble:heading.level3"),
  pressed("bulletItem", "key:bulletList", call("commands.toggleBulletList()", TOOLBAR), "context:list.leave", "bubble:list.leave"),
  pressed("numberedList", "key:numberedList"),
  pressed("quote", "key:quote"),
  sheetGap("u alatu nema naredbe koja citat vraća u odlomak s navodnicima", "context:quote.back", "bubble:quote.back"),
  sheetGap("u alatu nema naredbe za izmjenu navoda na kojem je pokazivač", "context:citation.open", "object:editCite"),
  sheetGap("u alatu nema naredbe za uklanjanje navoda", "context:citation.remove"),
  both("sample:sentenceUp", [[`${APP}sentence/sentence-menu.ts`, "moveSentenceInEditor(editor, direction)"], [`${CORE}sentence-move.ts`, '"Alt-ArrowUp": () => moveSentenceInEditor(this.editor, "up")']], "key:moveSentence"),
  both("sample:sentenceDown", [[`${APP}sentence/sentence-menu.ts`, "moveSentenceInEditor(editor, direction)"], [`${CORE}sentence-move.ts`, '"Alt-ArrowDown": () => moveSentenceInEditor(this.editor, "down")']], "key:moveSentence"),
  both("sample:order", [[`${APP}ogl-naredbe-a/SampleADialogs.tsx`, "moveChapterInEditor(editor, "], [`${CORE}editor.ts`, '"Alt-Shift-ArrowUp": () => moveChapterInEditor(this.editor, "up")'], [TOOLBAR, 'moveChapterInEditor(editor, id === "heading.up" ? "up" : "down")']],
    "key:moveChapter", "context:heading.up", "context:heading.down"),
  ...["moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock"].map((id) => toolGap(id, NO_BLOCK_HANDLE)),
  // Things put into the text.
  both("table", [[TOOLBAR, "tablica: () => table.open()"], [TOOLBAR, "table: writeOk && table.availability.enabled ? () => table.open()"]], "slash:tablica"),
  both("image", [[TOOLBAR, "slika: () => image.open()"], [TOOLBAR, "image: writeOk && image.availability.enabled ? () => image.open()"]], "slash:slika"),
  both("footnote", [[PALETTE, "slashCommandsOf(editor)"], [PALETTE, "later(offered.fusnota)"]], "slash:fusnota"),
  both("xref", [[PALETTE, "later(offered.ref)"], [TOOLBAR, 'ref: () => v3.openInsert?.("crossReference")'], [TOOLBAR, 'v3.openInsert?.("crossReference") : undefined']], "slash:ref", "context:heading.xref"),
  both("phrase", [[PALETTE, "slashCommandsOf(editor)"], [PALETTE, "later(offered.fraza)"]], "slash:fraza"),
  // On a picture the button's "Uredi" opens the caption window instead (context-object.ts).
  both("sample:tables", [[TOOLBAR, "editTable: { run: () => { if (!table.edit())"], [TOOLBAR, "runObjectAction(editor, id, () => table.edit())"]], "context:object.edit"),
  sheetGap("alat otvara prozor tablice, a ovo mijenja tablicu izravno, drugim kodom",
    "click:table", "object:rowAdd", "object:columnAdd", "object:rowDelete", "object:columnDelete", "object:tableHeader"),
  sheetGap(NO_OBJECT_TOOL, "context:object.remove", "object:removeObject", "bubble:removeObject"),
  sheetGap(NO_OBJECT_TOOL, "object:openObject", "bubble:openObject"),
  sheetGap(NO_OBJECT_TOOL, "object:tableToText", "bubble:tableToText"),
  sheetGap("u alatu nema naredbe za natpis", "object:caption"),
  sheetGap("u alatu nema naredbe za položaj i zamjenu slike", "object:placement", "object:replace"),
  sheetGap("u alatu nema naredbe za grafikon iz tablice", "object:chartBar", "object:chartLine"),
  toolGap("sample:variant", "na listu nema puta za novu inačicu odlomka"),
  sheetGap("u alatu nema naredbe za izbor među inačicama (postoji samo u izborniku Uredi)", "context:variant.keep", "context:variant.ask"),
  ...["chapter", "specialChar", "importFile", "sheetToc", "sample:math", "sample:inline", "sample:chem", "sample:code", "sample:part", "sample:cover"].map((id) => toolGap(id, NO_INSERT)),
  // The look of the text.
  ...["caseUp", "caseLow", "caseFirst", "sample:strike", "sample:sub", "sample:sup", "sample:clean", "sample:transform"].map((id) => toolGap(id, NO_LOOK)),
  toolGap("bar:look", "na listu nema prenošenja oblikovanja"),
  toolGap("bar:row:align", "na listu nema poravnanja odlomka"),
  both("cleanText", [[TOOLBAR, "listenCleanKey(toggleClean)"], [TOOLBAR, "event.preventDefault(); toggleClean(); }"]], "key:cleanText"),
  // Writing tools that work beside the text.
  toolOnly("dictate", "uključuje mikrofon, pa traži izričit izbor"),
  toolGap("sample:style", "na listu nema izbora stila ni poravnanja"),
  toolOnly("sample:structure", "prikazuje strukturu cijelog rada"),
  toolOnly("sample:editWork", "naslov i profil čuvaju se izvan editora"),
  toolOnly("sample:bookmark", "oznaka mjesta ne mijenja rad"),
  toolOnly("sample:stash", "otvara prozor za upis isječka koji nije u tekstu"),
];
