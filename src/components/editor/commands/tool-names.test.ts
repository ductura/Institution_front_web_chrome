// @vitest-environment jsdom
// ED-POB-104, ED-POB-04: "Svi alati" finds a tool by the name Word and LibreOffice use, and marks the one the student means.
// The list is the page's own: the palette's commands with the tool row's, everything on the page offered.
import { Editor } from "@tiptap/core";
import { afterAll, describe, expect, it } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { offerToolbarAction, type ToolbarPaletteRequest } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { toolSections, type ToolCommand } from "./all-tools-logic";
import { withBarEntries } from "./bar-entries";
import { EDITOR_DIALOGS, offerDialog } from "./dialog-request";
import { paletteActions } from "./palette";
import { NAMED_TOOLS, withToolNames } from "./tool-names";
import { offerWorkHistory } from "./work-history-event";

const ON_ROW: ToolbarPaletteRequest[] = ["sheetToc", "dictate", "characters", "citation", "diff", "structure"];
const withdraw = [...EDITOR_DIALOGS.map((name) => offerDialog(name)), ...ON_ROW.map((name) => offerToolbarAction(name)), offerWorkHistory()];
const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: {
  type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Ogledni redak." }] }] } });
const BAR = [{ id: "look", label: "Prenesi oblikovanje", run: () => {} }, { id: "underline", label: "Podcrtano", run: () => {} }];
/** A chapter and a source of the work, which Enter would jump to or cite. */
const OWN_TEXT: ToolCommand[] = ["Usporedba obrazovnih sustava", "Pregled hrvatske povijesti", "Način života u gradu", "Opis istraživanja", "Kompost"]
  .map((label, at) => ({ id: at === 3 ? "heading:1" : `source:${at}`, label, group: at === 3 ? "Poglavlja" : "Izvori", searchOnly: true }));
const listed = withBarEntries(paletteActions(editor, () => {}, () => {}), BAR, "Naredbe");
const commands = withToolNames([...listed.map((command) => ({ ...command, disabled: false })), ...OWN_TEXT]);
afterAll(() => { withdraw.forEach((take) => take()); editor.destroy(); });

const search = (query: string, from = commands) => toolSections(from, { query, recentTitle: "", bestTitle: "" }).flatMap((section) => section.items);
const marked = (query: string, from = commands) => {
  const items = search(query, from);
  return items.find((command) => !command.disabled)?.id;
};

describe("other programs' names", () => {
  it("belong to commands the palette lists", () => {
    const ids = new Set(listed.map(({ id }) => id));
    expect(NAMED_TOOLS.filter((id) => !ids.has(id))).toEqual([]);
  });

  it.each([
    ["Umetni fusnotu", "footnote"], ["insert footnote", "footnote"],
    ["Unakrsna referenca", "xref"], ["cross-reference", "xref"],
    ["Caption", "table"], ["opis slike", "image"], ["opis", "table"],
    ["ručni prijelom", "sample:pageBreak"], ["insert page break", "sample:pageBreak"],
    ["tablica sadrzaja", "sheetToc"], ["Table of Contents", "sheetToc"],
    ["hiperveza", "sample:link"], ["jednadzba", "sample:math"], ["simbol", "specialChar"],
    ["Očisti oblikovanje", "sample:clean"], ["change case", "sample:transform"],
    ["Bibliografija", "sample:bibliography"], ["literatura", "sample:bibliography"],
    ["word count", "stats"], ["brojenje riječi", "stats"],
    ["margine", "sample:page"], ["Navigation pane", "outline"], ["track changes", "sample:changes"],
    ["bold", "bold"], ["numbering", "numberedList"], ["find and replace", "find"],
    ["underline", "sample:underline"], ["nadji i zamijeni", "find"], ["automatska provjera pravopisa", "spellingToggle"], ["format painter", "bar:look"],
    ["heading 1", "heading1"], ["heading 2", "heading2"], ["Heading 3", "heading3"], ["new comment", "comment"],
    ["record changes", "sample:changes"], ["evidentiraj promjene", "sample:changes"], ["popis slika", "sheetToc"], ["table of figures", "sheetToc"],
    ["find & replace", "find"], ["header and footer", "sample:page"], ["umetni natpis", "table"], ["outline", "outline"],
    ["clear direct formatting", "sample:clean"], ["format paintbrush", "bar:look"], ["obostrano", "sample:style"],
  ])("%s marks %s", (query, id) => { expect(marked(query)).toBe(id); });

  it("lists every tool of Word's Reference tab for that word", () => {
    const ids = search("Reference").map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(["cite", "newSource", "footnote", "xref", "sheetToc", "sample:bibliography"]));
  });

  it("never push our own names aside, the replaced ones included", () => {
    const folded = (value: string) => value.toLocaleLowerCase("hr");
    for (const command of commands.filter(({ searchOnly }) => !searchOnly)) {
      const items = search(command.label);
      expect(folded(items[0]!.label), command.label).toBe(folded(command.label));
    }
    expect(marked("komentar")).toBe("comment");
    expect(marked("tablica")).toBe("table");
    expect(marked("popis")).toBe("bulletItem");
  });

  it("stand before the student's own chapters and sources, whose Enter would write into the text", () => {
    expect(marked("usporedba")).toBe("compare");
    expect(marked("pregled")).not.toMatch(/^(source|heading):/u);
    expect(marked("način")).toBe("focus");
    expect(marked("kompost")).toBe("source:4");
  });

  it("lead from the spelling check to the next mistake, never to its switch", () => {
    for (const query of ["provjera", "provjera pravopisa", "spelling", "spell check"]) expect(marked(query), query).not.toBe("spellingToggle");
    expect(marked("provjera pravopisa")).toBe("spellingNext");
  });

  it("leave out words that mean something else there", () => {
    expect(marked("paste")).toBeUndefined();
    expect(marked("open")).toBeUndefined();
    // A section with its own page setup: we have a new page only.
    for (const query of ["section break", "prijelom odjeljka"]) expect(marked(query), query).toBeUndefined();
  });

  it("mark nothing that cannot run", () => {
    const off = (...ids: string[]) => commands.map((command) => ({ ...command, disabled: ids.includes(command.id) }));
    expect(marked("umetni fusnotu", off("footnote"))).toBeUndefined();
    expect(marked("caption", off("table"))).toBe("image");
  });
});
