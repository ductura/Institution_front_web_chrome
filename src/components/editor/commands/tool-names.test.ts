// ED-POB-104, ED-POB-04: "Svi alati" finds a tool by the name Word and LibreOffice use, and marks the one the student means.
import { describe, expect, it } from "vitest";

import { firstTool, toolSections, type ToolCommand } from "./all-tools-logic";
import { commandGlyph } from "./command-glyphs";
import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";
import { NAMED_TOOLS, toolNames } from "./tool-names";

/** Every command the sample lists, under our id where ours answers, and our own structure view, all able to run. */
const commands: ToolCommand[] = [
  ...SAMPLE_COMMANDS.map((entry) => ({ id: entry.ours ?? sampleEntryId(entry), label: entry.name, group: entry.group as string })),
  { id: "outline", label: "Struktura rada", group: "Pregled" },
].map((command) => ({ ...command, also: toolNames(command.id) }));
const search = (query: string, from = commands) => toolSections(from, query, [], "Nedavno").flatMap((section) => section.items);
const marked = (query: string, from = commands) => {
  const items = search(query, from);
  return items[firstTool(items, query)]?.id;
};

describe("other programs' names", () => {
  it("belong to commands of ours only", () => {
    for (const id of NAMED_TOOLS) expect(commandGlyph(id), id).not.toBe(commandGlyph("unknown-id"));
  });

  it.each([
    ["Umetni fusnotu", "footnote"], ["insert footnote", "footnote"],
    ["Unakrsna referenca", "xref"], ["cross-reference", "xref"],
    ["Caption", "table"], ["opis slike", "image"], ["opis", "table"],
    ["Prijelom odjeljka", "sample:pageBreak"], ["section break", "sample:pageBreak"],
    ["tablica sadrzaja", "sheetToc"], ["Table of Contents", "sheetToc"],
    ["hiperveza", "sample:link"], ["jednadzba", "sample:math"], ["simbol", "specialChar"],
    ["Očisti oblikovanje", "sample:clean"], ["change case", "sample:transform"],
    ["Bibliografija", "sample:bibliography"], ["word count", "stats"], ["brojenje riječi", "stats"],
    ["margine", "sample:page"], ["Navigation pane", "outline"], ["track changes", "sample:changes"],
    ["bold", "bold"], ["numbering", "numberedList"], ["find and replace", "find"],
  ])("%s marks %s", (query, id) => { expect(marked(query)).toBe(id); });

  it("lists every tool of Word's Reference tab for that word", () => {
    const ids = search("Reference").map(({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(["cite", "newSource", "footnote", "xref", "sheetToc", "sample:bibliography"]));
  });

  it("never push our own names aside", () => {
    for (const entry of commands) {
      const label = search(entry.label)[firstTool(search(entry.label), entry.label)]?.label;
      expect(label?.toLowerCase(), entry.label).toContain(entry.label.toLowerCase());
    }
    expect(marked("tablica")).toBe("table");
    expect(marked("popis")).toBe("bulletItem");
  });

  it("mark nothing that cannot run", () => {
    const off = commands.map((command) => ({ ...command, disabled: command.id === "footnote" || command.id === "toFootnote" }));
    expect(marked("umetni fusnotu", off)).toBeUndefined();
    expect(marked("caption", commands.map((command) => ({ ...command, disabled: command.id === "table" })))).toBe("image");
  });
});
