// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { ImportRefs } from "./StudentBibliographyHost";
import { previewList } from "./pasted-list";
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

async function mount() {
  const editor = new Editor({ extensions: createEditorExtensionsV2(), content: { type: "doc", attrs: { sources: [] },
    content: [{ type: "paragraph", attrs: { nodeId: uuid() }, content: [{ type: "text", text }] }] } });
  const host = document.createElement("div");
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
  await click(t.plainList);
  await paste([book, article.replace("2022", "2021"), "nepotpuno"].join("\n"));
  await click(t.checkList);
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
