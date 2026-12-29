// @vitest-environment jsdom
import { Editor, getSchema } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { MAX_DOCUMENT_SOURCES } from "@/domain/document/schema";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { citationLabelPlugin } from "../../sources-mention/citation-labels";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../../citation-styles/catalog";
import { ImportRefs } from "./StudentBibliographyHost";
import { createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { bibliographyText, previewList } from "./pasted-list";
import { bibliographyStudentHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const book = "Primjer, A. (2022). Ogledna knjiga. Grad: Nakladnik.";
const article = "Primjer, A. (2022). Ogledni članak. Časopis, 4(2), 5–9.";
const text = "Vidjeti (Primjer, 2022).";
const uuid = () => crypto.randomUUID();

it("checks numbered lines, skips duplicate and malformed entries, flags ambiguous citations", () => {
  const list = ["[1] " + book, "2. " + article, "", book, "nepoznat zapis", book.replace("2022", "0000")];
  const rows = previewList(list.join("\r\n"), [], text, uuid)!;
  expect(rows).toHaveLength(5);
  expect(rows[0]).toMatchObject({ matches: 1, ambiguous: true, source: { type: "book", place: "Grad", publisher: "Nakladnik" } });
  expect(rows[1]).toMatchObject({ matches: 1, ambiguous: true, source: { type: "article", journal: "Časopis", pages: "5–9", volume: "4", issue: "2" } });
  expect(rows.slice(2).map((row) => "problem" in row && row.problem)).toEqual(["duplicate", "unrecognized", "invalid"]);
  const sources = rows.flatMap((row) => "source" in row ? [row.source] : []);
  expect(previewList(book, [sources[1]!], text, uuid)?.[0]).toMatchObject({ ambiguous: true });
  expect(previewList(book, [sources[0]!], text, uuid)?.[0]).toMatchObject({ problem: "duplicate" });
  expect(previewList((book + "\n").repeat(501), [], text, uuid)).toBeNull();
});

let dispose = () => {};
afterEach(() => dispose());

async function mount(content?: Editor["options"]["content"], prepare = true) {
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: content ?? { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text }] }] } });
  const host = document.createElement("dialog");
  host.open = true;
  document.body.append(host);
  const root = createRoot(host);
  dispose = () => { act(() => root.unmount()); editor.destroy(); host.remove(); };
  await act(async () => root.render(createElement(ImportRefs, { editor, editable: true, sources: [] })));
  const click = async (label: string) => act(async () => {
    [...host.querySelectorAll("button")].find((item) => item.textContent === label)!.click();
  });
  const paste = async (value: string) => act(async () => {
    const area = host.querySelector("textarea")!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
  if (prepare) {
    await click(t.plainList);
    await paste([book, article.replace("2022", "2021"), "nepotpuno"].join("\n"));
    await click(t.checkList);
  }
  return { host, editor, click, paste };
}

it("only imports checked sources after confirmation, keeping the document text and citations intact", async () => {
  const { host, editor, click } = await mount();
  const content = editor.getJSON().content;
  expect(host.textContent).toContain(t.listHint(true, 1, false));
  expect(host.textContent).toContain(t.listProblem.unrecognized);
  const checks = host.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
  expect(checks).toHaveLength(2);
  expect(checks[0]!.checked).toBe(false);
  await act(async () => checks[0]!.click());
  expect(editor.state.doc.attrs.sources).toEqual([]);
  await click(t.addSelected(1));
  expect(editor.state.doc.attrs.sources).toMatchObject([{ title: "Ogledna knjiga" }]);
  expect(editor.getJSON().content).toEqual(content);
});

it("discards a stale preview after work changes or pasted text edits", async () => {
  const { host, editor, click, paste } = await mount();
  const select = () => act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await select();
  editor.commands.insertContent("Novi tekst.");
  await click(t.addSelected(1));
  expect(host.textContent).toContain(t.listStale);
  await click(t.checkList);
  await select();
  await paste(article);
  expect(host.querySelector("input[type=checkbox]")).toBeNull();
  expect(editor.state.doc.attrs.sources).toEqual([]);
});

const pair = book.replace("Primjer, A.", "Primjer, A. i Uzorak, B.");
const trio = article.replace("Primjer, A.", "Primjer, A., Uzorak, B. i Ogled, C.");

it.each([" i ", ", ", ", & ", " & ", "; "])("reads author pairs separated by %j and only matches both surnames in order", (separator) => {
  const work = "(Primjer, 2022) (Primjer i Uzorak, 2022) (Uzorak i Primjer, 2022) (Primjer & Uzorak, 2022)";
  const rows = previewList(pair.replace(" i ", separator), [], work, uuid)!;
  expect(rows[0]).toMatchObject({ matches: 2, ambiguous: false, source: { authors: [
    { kind: "person", family: "Primjer", given: "A." }, { kind: "person", family: "Uzorak", given: "B." },
  ] } });
});

it("accepts full names in the editor's bibliography format, including a surname prefix", () => {
  const full = "Primjer, Ana, de Uzorak, Mia i Ogled-Primjer, Ivo (2022) Naslov. Grad: Nakladnik.";
  expect(previewList(full, [], text, uuid)?.[0]).toMatchObject({ matches: 0, source: { authors: [
    { family: "Primjer", given: "Ana" }, { family: "de Uzorak", given: "Mia" }, { family: "Ogled-Primjer", given: "Ivo" },
  ] } });
});

it("uses the document's author limit without truncating the byline", () => {
  const names = Array.from({ length: 51 }, () => "Primjer, A.").join("; ");
  expect(previewList(book.replace("Primjer, A.", names), [], text, uuid)?.[0]).toMatchObject({ problem: "invalid" });
});

it("only groups abbreviated matches for sources with three or more authors", () => {
  const work = "(Primjer i sur., 2022) (Primjer i Uzorak, 2022) (Primjer, 2022)";
  const second = trio.replace("Ogled, C.", "Treći, Č. Đ.").replace("Ogledni članak", "Drugi članak");
  const rows = previewList([book, trio, second].join("\n"), [], work, uuid)!;
  expect(rows[0]).toMatchObject({ matches: 1, ambiguous: false });
  expect(rows[1]).toMatchObject({ matches: 1, ambiguous: true });
  expect(rows[2]).toMatchObject({ matches: 1, ambiguous: true });
  const existing = rows.flatMap((row) => "source" in row ? [row.source] : []);
  expect(previewList(second, existing.slice(0, 2), work, uuid)?.[0]).toMatchObject({ ambiguous: true });
});

it.each(["Primjer, A. i sur.", "Primjer, A. et al.", "Primjer, A., Uzorak", "Primjer, A. i B. Uzorak", "Primjer, A., & Uzorak, B. i"])
  ("refuses incomplete rather than partial contributor lists (%s)", (byline) => {
    expect(previewList(book.replace("Primjer, A.", byline), [], text, uuid)?.[0]).toMatchObject({ problem: "unrecognized" });
  });

it("preserves all coauthors in order after the student confirms a pasted article", async () => {
  const { host, editor, click, paste } = await mount();
  const content = editor.getJSON().content;
  await paste(trio);
  await click(t.checkList);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(editor.state.doc.attrs.sources).toMatchObject([{ type: "article", authors: [
    { family: "Primjer", given: "A." }, { family: "Uzorak", given: "B." }, { family: "Ogled", given: "C." },
  ] }]);
  expect(editor.getJSON().content).toEqual(content);
});

it("previews only confirmed sources and selects the requested citation across marks without rewriting text", async () => {
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: "Prvo (Primjer, 2022). Drugo (Primjer, 2021)." }] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: "Treće 📖 (Pri" }, { type: "text", marks: [{ type: "bold" }], text: "mjer" }, { type: "text", text: ", 2022)." },
    ] },
  ] });
  expect(host.querySelector("mark")).toBeNull();
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(host.textContent).toContain(t.possibleCitation(1, 2));
  const doc = editor.state.doc;
  await click(t.nextPossible);
  expect(host.textContent).toContain(t.possibleCitation(2, 2));
  expect(host.querySelector("mark")?.parentElement?.textContent).toContain("Treće 📖");
  let closed = false;
  host.addEventListener("cancel", () => { closed = true; });
  await click(t.showPossible);
  expect(closed).toBe(true);
  expect(editor.state.doc).toBe(doc);
  const { from, to } = editor.state.selection;
  expect(doc.textBetween(from, to)).toBe("(Primjer, 2022)");
  expect(doc.resolve(from).parent.textContent).toContain("Treće");
});

it("refuses a stale jump after the work changes", async () => {
  const { host, editor, click } = await mount();
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  editor.commands.insertContent("Izmjena.");
  const state = editor.state;
  await click(t.showPossible);
  expect(host.textContent).toContain(t.outdatedPossible);
  expect(editor.state).toBe(state);
  expect(host.querySelector("mark")).toBeNull();
});

it.each([
  ["Primjer, A. (ur.) (2022). Druga knjiga. Grad: Nakladnik.", true],
  ["Primjer, A. (2022b). Druga knjiga. Grad: Nakladnik.", true],
  ["Primjer, A. (2022, 5. svibnja). Drugi članak. Grad: Nakladnik.", true],
  ["Primjerović, A. (ur.) (2022). Druga knjiga. Grad: Nakladnik.", false],
  ["Primjer, A. (ur.) (2021). Druga knjiga. Grad: Nakladnik.", false],
])("counts a line it cannot read against a citation that fits it: %s", (other, ambiguous) => {
  for (const [lines, at] of [[[book, other], 0], [[other, book], 1]] as const) {
    const rows = previewList(lines.join("\n"), [], text, uuid)!;
    expect(rows[at]).toMatchObject({ matches: 1, ambiguous });
    expect(rows[1 - at]).toMatchObject({ problem: "unrecognized" });
  }
});

it("keeps a readable byline in the ambiguity check even if the edition cannot be imported", async () => {
  const edition = "[2] Primjer, Ivo (2022). Druga knjiga. 2. izd. Grad: Nakladnik.";
  const rows = previewList([edition, book].join("\n"), [], text, uuid)!;
  expect(rows[0]).toMatchObject({ problem: "unrecognized" });
  expect(rows[1]).toMatchObject({ matches: 1, ambiguous: true });
  for (const other of [edition.replace("Primjer", "Drugi"), edition.replace("2022", "2021")]) {
    expect(previewList([book, other].join("\n"), [], text, uuid)![0]).toMatchObject({ ambiguous: false });
  }
  const { host, click, paste, editor } = await mount();
  const original = editor.state.doc.content;
  await paste([book, edition].join("\n"));
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.unrecognized);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(editor.state.doc.attrs.sources).toHaveLength(1);
  expect(editor.state.doc.content.eq(original)).toBe(true);
  expect(host.textContent).not.toContain(t.inspectLink);
  expect(host.textContent).not.toContain(t.showPossible);
});

it("does not offer a jump for ambiguous author and year matches", async () => {
  const { host, click, paste } = await mount();
  await paste([book, article].join("\n"));
  await click(t.checkList);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(host.textContent).not.toContain(t.showPossible);
});

it("never joins citation fragments across inline nodes or paragraph boundaries", async () => {
  const { host } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: "(Pri" }, { type: "citation", attrs: { sourceId: uuid() } }, { type: "text", text: "mjer, 2022). (Primjer, " },
    ] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: "2022)." }] },
  ] });
  expect(host.textContent).toContain(t.listHint(true, 0, false));
});

it("recognizes Croatian page locators without guessing a year suffix or swallowing a note", () => {
  const valid = ["(Primjer, 2022: 9)", "(Primjer, 2022: 3–4)", "(Primjer,\u00a02022, str.\u202f10-12)"];
  const invalid = ["(Primjer, 2022a: 9)", "(Primjer, 2022: vidi bilješku)", "(Primjer, 2022: 5; bilješka)",
    "(Primjer, 2022: 8–)", "(Primjer, 2022;\nPrimjer, 2022)", "(Primjer, 2022;)"];
  const work = [...valid, ...invalid].join(" ");
  const row = previewList(book, [], work, uuid)![0]!;
  if ("problem" in row) throw Error(row.problem);
  expect(row.positions.map(({ from, to }) => work.slice(from, to))).toEqual(valid);
});

it("selects just the safe citation in a group across marks, skipping ambiguous surnames and preserving page numbers", async () => {
  const { host, editor, click, paste } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: "📖 (Uzorčić i sur., 2021: 9). Usporedba (Primjer, 2022: 8;  Uzor" },
      { type: "text", marks: [{ type: "italic" }], text: "čić i sur." },
      { type: "text", text: ", 2021: " },
      { type: "text", marks: [{ type: "bold" }], text: "3–4" },
      { type: "text", text: " ; Primjer, 2022: 2)." },
    ] },
  ] });
  await paste([book, article, trio.replace("Primjer", "Uzorčić").replace("2022", "2021")].join("\n"));
  await click(t.checkList);
  expect(host.textContent).toContain(t.listHint(true, 2, true));
  expect(host.textContent).toContain(t.listHint(false, 2, false));
  const checks = host.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
  await act(async () => checks[0]!.click());
  await act(async () => checks[2]!.click());
  await click(t.addSelected(2));
  expect(host.textContent).toContain(t.possibleCitation(1, 2));
  expect(host.querySelector("mark")?.textContent).toBe("(Uzorčić i sur., 2021: 9)");
  const doc = editor.state.doc;
  await click(t.nextPossible);
  expect(host.querySelector("mark")?.textContent).toBe("Uzorčić i sur., 2021: 3–4");
  await click(t.showPossible);
  const { from, to } = editor.state.selection;
  expect(doc.textBetween(from, to)).toBe("Uzorčić i sur., 2021: 3–4");
  expect(editor.state.doc).toBe(doc);
});

const heading = (value: string) => ({ type: "heading", attrs: { nodeId: uuid(), level: 2 }, content: [{ type: "text", text: value }] });
const paragraph = (value: string) => ({ type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: value }] });

it("keeps the editor’s list numbers for citation matching and rejects an oversized section", () => {
  const doc = getSchema(createEditorExtensionsV5()).nodeFromJSON({ type: "doc", attrs: { sources: [] }, content: [
    paragraph("Izvor [2]."), heading("Literatura"), { ...paragraph(book), type: "orderedItem" },
    { ...paragraph(article), type: "orderedItem" }, { ...paragraph("Dopuniti"), type: "bulletItem" },
  ] });
  const list = ["1. " + book, "2. " + article, "Dopuniti"].join("\n");
  expect(bibliographyText(doc, list.length - 1)).toBeNull();
  expect(bibliographyText(doc, list.length)).toBe(list);
  expect(previewList(list, [], doc, uuid)?.[1]).toMatchObject({ numbered: [{ page: "" }] });
});

it("takes the bibliography section on request and keeps the original text through review and confirmed import", async () => {
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    paragraph(text), heading("7. Popis literature:"), { ...paragraph(book), content: [
      { type: "text", text: book.slice(0, 10) }, { type: "text", marks: [{ type: "italic" }], text: book.slice(10) },
    ] }, paragraph("Provjeriti"), heading("Prilozi"), paragraph(article),
  ] }, false);
  const state = editor.state;
  await click(t.plainList);
  expect(host.querySelector("textarea")?.value).toBe("");
  await click(t.takeBibliography);
  expect(host.querySelector("textarea")?.value).toBe(book + "\nProvjeriti");
  expect(host.textContent).not.toContain(t.takeBibliography);
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.unrecognized);
  expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(editor.state).toBe(state);
  await click(t.addSelected(1));
  expect(editor.state.doc.attrs.sources).toMatchObject([{ title: "Ogledna knjiga" }]);
  expect(editor.state.doc.content.eq(state.doc.content)).toBe(true);
  expect(host.querySelector("mark")?.textContent).toBe("(Primjer, 2022)");
});

it.each([
  [paragraph("Literatura"), paragraph(book)],
  [heading("Literatura"), heading("Prilozi"), paragraph(book)],
  [heading("Literatura"), paragraph(book), heading("References"), paragraph(article)],
  [heading("Literatura"), paragraph(book), { type: "paragraph", content: [{ type: "citation", attrs: { sourceId: uuid() } }] }],
])("leaves an absent, empty, ambiguous or embedded bibliography for manual selection (%#)", async (...content) => {
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [] }, content }, false);
  const state = editor.state;
  await click(t.plainList);
  await click(t.takeBibliography);
  expect(host.querySelector("textarea")?.value).toBe("");
  expect(host.textContent).toContain(t.chooseBibliography);
  expect(host.textContent).toContain(t.takeSelection);
  expect(editor.state).toBe(state);
});

it("reads only selected paragraphs, preserving marks and the document until explicit import", async () => {
  const prefix = "Tekst prije popisa. ";
  const suffix = " Ostatak dokumenta.";
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: prefix + book.slice(0, 12) },
      { type: "text", marks: [{ type: "italic" }], text: book.slice(12) },
    ] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: article },
    ] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: "Provjeriti" + suffix }] },
  ] }, false);
  editor.commands.setTextSelection({ from: 1 + prefix.length, to: editor.state.doc.content.size - 1 - suffix.length });
  const state = editor.state;
  await click(t.plainList);
  expect(host.querySelector("textarea")?.value).toBe("");
  await click(t.takeSelection);
  expect(host.querySelector("textarea")?.value).toBe([book, article, "Provjeriti"].join("\n"));
  expect(host.textContent).not.toContain(t.takeSelection);
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.unrecognized);
  expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(2);
  expect(editor.state).toBe(state);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(editor.state.doc.attrs.sources).toMatchObject([{ title: "Ogledna knjiga" }]);
  expect(editor.state.doc.content.eq(state.doc.content)).toBe(true);
});

it("never falls back to the whole document for a caret or overwrites a typed list", async () => {
  const { host, click, paste, editor } = await mount(undefined, false);
  await click(t.plainList);
  await click(t.takeSelection);
  expect(host.textContent).toContain(t.chooseSelection);
  expect(host.querySelector("textarea")?.value).toBe("");
  await paste(book);
  expect(host.textContent).not.toContain(t.takeSelection);
  expect(host.querySelector("textarea")?.value).toBe(book);
  expect(editor.state.doc.attrs.sources).toEqual([]);
});

it("refuses a selection containing an embedded citation instead of silently dropping it", async () => {
  const id = uuid();
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [{
    id, type: "book", title: "Ogled", authors: [{ kind: "person", family: "Primjer", given: "A." }],
    place: "Grad", publisher: "Nakladnik", year: 2022,
  }] }, content: [{ type: "paragraph", attrs: { nodeId: uuid() }, content: [
    { type: "text", text: book }, { type: "citation", attrs: { sourceId: id } },
  ] }] }, false);
  editor.commands.setTextSelection({ from: 1, to: editor.state.doc.content.size - 1 });
  const state = editor.state;
  await click(t.plainList);
  await click(t.takeSelection);
  expect(host.textContent).toContain(t.selectionObjects);
  expect(host.querySelector("textarea")?.value).toBe("");
  expect(editor.state).toBe(state);
});

it("keeps the selection and checked list for retry when an editor lock rejects the import", async () => {
  const { editor, host, click } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text }] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: book }] },
  ] }, false);
  let locked = true;
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !locked || !tr.docChanged }));
  const to = editor.state.doc.content.size - 1;
  editor.commands.setTextSelection({ from: to - book.length, to });
  const { doc, selection } = editor.state;
  await click(t.plainList);
  await click(t.takeSelection);
  await click(t.checkList);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(editor.state.doc).toBe(doc);
  expect(host.textContent).not.toContain(t.listAdded(1));
  expect(host.textContent).toContain(t.listRejected);
  expect(host.querySelector("mark")).toBeNull();
  expect(host.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked).toBe(true);
  expect(host.querySelector("textarea")?.value).toBe(book);
  locked = false;
  await click(t.addSelected(1));
  expect(host.textContent).toContain(t.listAdded(1));
  expect(host.querySelector("mark")?.textContent).toBe("(Primjer, 2022)");
  expect(editor.state.doc.attrs.sources).toHaveLength(1);
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.duplicate);
  expect(host.querySelector("input[type=checkbox]")).toBeNull();
  expect(editor.state.selection.eq(selection)).toBe(true);
  expect(editor.state.doc.content.eq(doc.content)).toBe(true);
});

it("adds only the last available source and blocks a second import at the document limit", async () => {
  const sources = Array.from({ length: MAX_DOCUMENT_SOURCES - 1 }, (_, i) => ({
    id: uuid(), type: "book", year: 2000, title: "Ogled " + i, publisher: "Naklada", place: "Grad",
    authors: [{ kind: "organization", name: "Udruga" }],
  }));
  const { editor, host, click } = await mount({ type: "doc", attrs: { sources }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text }] },
  ] });
  const { doc } = editor.state;
  const [first, second] = host.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
  await act(async () => first!.click());
  await act(async () => second!.click());
  expect(host.textContent).toContain(t.listCapacity(1));
  await click(t.addSelected(2));
  expect(editor.state.doc).toBe(doc);
  await act(async () => second!.click());
  await click(t.addSelected(1));
  const full = editor.state.doc;
  expect(full.attrs.sources).toHaveLength(MAX_DOCUMENT_SOURCES);
  expect(full.attrs.sources.slice(0, -1)).toEqual(sources);
  expect(full.content.eq(doc.content)).toBe(true);
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.duplicate);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(host.textContent).toContain(t.listCapacity(0));
  await click(t.addSelected(1));
  expect(editor.state.doc).toBe(full);
});

async function linkable(body: string) {
  const panel = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text: body }] },
  ] });
  panel.editor.registerPlugin(citationLabelPlugin(() => citationStyleOf(DEFAULT_STYLE_ID)!));
  await act(async () => panel.host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await panel.click(t.addSelected(1));
  return panel;
}

it("links only after a separate preview and confirmation and keeps punctuation, locator and the import on undo", async () => {
  const body = "Usp. 📖 (Primjer, 2022: 3–4), zatim (Primjer, 2022).";
  const { host, editor, click } = await linkable(body);
  const original = editor.state.doc;
  await click(t.inspectLink);
  expect(host.textContent).toContain(t.linkResult);
  expect(document.activeElement).toBe(host.querySelector("[role=status] strong")?.parentElement);
  document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
  expect(document.activeElement?.textContent).toBe(t.linkConfirm);
  await click(t.linkCancel);
  expect(editor.state.doc).toBe(original);
  await click(t.inspectLink);
  await click(t.linkConfirm);
  expect(host.textContent).toContain(t.linked);
  expect(host.textContent).not.toContain(t.listAdded(1));
  const first = editor.state.doc;
  const id = first.attrs.sources[0].id;
  expect(first.firstChild!.toJSON().content).toMatchObject([
    { text: "Usp. 📖 " }, { type: "citation", attrs: { sourceId: id, locator: "3–4" } }, { text: ", zatim (Primjer, 2022)." },
  ]);
  expect(host.querySelector("mark")?.textContent).toBe("(Primjer, 2022)");
  await click(t.inspectLink);
  await click(t.linkConfirm);
  expect(editor.state.doc.firstChild!.child(3).attrs).toMatchObject({ sourceId: id, locator: null });
  expect(host.querySelector("mark")).toBeNull();
  act(() => { editor.commands.undo(); });
  expect(editor.state.doc.eq(first)).toBe(true);
  act(() => { editor.commands.undo(); });
  expect(editor.state.doc.eq(original)).toBe(true);
});

it("retains a rejected link for retry and rechecks the document at confirmation", async () => {
  const { host, editor, click } = await linkable(text);
  let locked = true;
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !locked || !tr.docChanged }));
  const original = editor.state.doc;
  await click(t.inspectLink);
  await click(t.linkConfirm);
  expect(host.textContent).toContain(t.linkUnavailable);
  expect(editor.state.doc).toBe(original);
  locked = false;
  await click(t.inspectLink);
  act(() => { editor.commands.insertContentAt(1, "Novi tekst. "); });
  const changed = editor.state.doc;
  await click(t.linkConfirm);
  expect(host.textContent).toContain(t.outdatedPossible);
  expect(editor.state.doc).toBe(changed);
});

it("keeps grouped, nested, formatted and bibliography matches for manual review only", async () => {
  const { host, click, editor } = await mount({ type: "doc", attrs: { sources: [] }, content: [
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [
      { type: "text", text: "(Primjer, 2022; Drugi, 2019). (usp. (Primjer, 2022)). " },
      { type: "text", text, marks: [{ type: "bold" }] },
    ] },
    { type: "heading", attrs: { nodeId: uuid(), level: 1 }, content: [{ type: "text", text: "Literatura" }] },
    { type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text }] },
  ] });
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  const original = editor.state.doc;
  for (let i = 1; i <= 4; i++) {
    expect(host.textContent).toContain(t.possibleCitation(i, 4));
    expect(host.textContent).not.toContain(t.inspectLink);
    expect(host.textContent).toContain(t.showPossible);
    await click(t.nextPossible);
  }
  expect(editor.state.doc).toBe(original);
});

const sameTitleArticle = article.replace("Ogledni članak", "Ogledna knjiga");
it.each([
  ["a different author with the same surname", book, book.replace("A.", "B.").replace("Nakladnik", "Drugi")],
  ["a different publisher", book, book.replace("Nakladnik", "Drugi")],
  ["a different journal", article, article.replace("Časopis", "Zbornik")],
  ["a different issue", article, article.replace("(2)", "(3)")],
  ["an article by the same author", book, sameTitleArticle],
  ["a book by the same author", sameTitleArticle, book],
])("does not offer a link when a duplicate title hides %s", async (_, first, other) => {
  const { host, editor, click, paste } = await mount();
  await paste([first, other].join("\n"));
  await click(t.checkList);
  expect(host.textContent).toContain(t.listProblem.duplicate);
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(host.textContent).not.toContain(t.inspectLink);
  expect(host.textContent).not.toContain(t.showPossible);
  expect(editor.state.doc.textContent).toBe(text);
});

it("treats a different page range dash as the same article", () => {
  const rows = previewList([article, article.replace("5–9", "5 - 9")].join("\n"), [], text, uuid)!;
  expect(rows[0]).toMatchObject({ matches: 1, ambiguous: false });
  expect(rows[1]).toMatchObject({ problem: "duplicate" });
});

it("keeps a unique citation linkable when the same entry is pasted twice", () => {
  const rows = previewList([book, book].join("\n"), [], text, uuid)!;
  expect(rows[0]).toMatchObject({ matches: 1, ambiguous: false });
  expect(rows[1]).toMatchObject({ problem: "duplicate" });
});

it("counts the byline of a skipped title against other entries even when the title already exists", () => {
  const existing = { year: 2022, title: "Ogledna knjiga", authors: [{ kind: "person", family: "Drugi", given: "Ivo" }] };
  const rows = previewList([book, article].join("\n"), [existing], text, uuid)!;
  expect(rows[0]).toMatchObject({ problem: "duplicate" });
  expect(rows[1]).toMatchObject({ matches: 1, ambiguous: true });
});

it("keeps nested matches after an inline citation for navigation only, then allows a standalone match", async () => {
  const id = uuid();
  const { host, editor, click } = await mount({ type: "doc", attrs: { sources: [{
    id, type: "book", year: 2020, title: "Ogled", authors: [{ kind: "organization", name: "Institut" }],
    place: "Grad", publisher: "Naklada",
  }] }, content: [{ type: "paragraph", attrs: { nodeId: uuid() }, content: [
    { type: "text", text: "(usp. " }, { type: "citation", attrs: { sourceId: id } },
    { type: "text", text: " i (Primjer, 2022)). Zatim (Primjer, 2022: 3)." },
  ] }] });
  editor.registerPlugin(citationLabelPlugin(() => citationStyleOf(DEFAULT_STYLE_ID)!));
  await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  await click(t.addSelected(1));
  expect(host.querySelector("mark")?.textContent).toBe("(Primjer, 2022)");
  expect(host.textContent).toContain(t.showPossible);
  expect(host.textContent).not.toContain(t.inspectLink);
  await click(t.nextPossible);
  expect(host.querySelector("mark")?.textContent).toBe("(Primjer, 2022: 3)");
  await click(t.inspectLink);
  await click(t.linkConfirm);
  expect(editor.state.doc.firstChild!.child(2).text).toBe(" i (Primjer, 2022)). Zatim ");
  expect(editor.state.doc.firstChild!.child(3).attrs.locator).toBe("3");
});

it("shows journal guidance before importing an article and clears it with the list", async () => {
  const { host, editor, click, paste } = await mount(undefined, false);
  const original = editor.state.doc;
  const advice = "bez recenzije";
  expect(host.textContent).not.toContain(advice);
  await paste("@article{x, title={Primjer}}");
  expect(host.textContent).toContain(advice);
  await paste("");
  await click(t.plainList);
  await paste(article);
  await click(t.checkList);
  expect(host.textContent).toContain(advice);
  await paste(book);
  await click(t.checkList);
  expect(host.textContent).not.toContain(advice);
  expect(editor.state.doc).toBe(original);
});
