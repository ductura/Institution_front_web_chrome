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
