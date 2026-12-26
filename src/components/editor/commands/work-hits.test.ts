// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { afterEach, expect, it } from "vitest";
import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "@/editor/extensions-v4";
import { PAGED_KEY, type Drawn } from "../../../../packages/app/src/host/editor/paged/paged-plugin";
import { workHits } from "./work-hits";

let current: Editor | undefined;
afterEach(() => { current?.destroy(); current = undefined; });

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const chapter = (text: string) => ({ ...paragraph(text), type: "heading", attrs: { level: 1 } });
function open(content: JSONContent[]) {
  current = new Editor({ enableCoreExtensions: V4_CORE_EXTENSIONS, element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: { type: "doc", content } });
  return current;
}

it("returns snippets in document order with actual page labels and selects the requested text", () => {
  const editor = open([chapter("Rezultati"), paragraph("Čaša vode."), chapter("Rasprava"), paragraph("Druga čaša.")]);
  expect(workHits(editor, " casa ").map((item) => item.note)).toEqual(["Rezultati", "Rasprava"]);
  const pageBreak = editor.state.doc.child(0).nodeSize + editor.state.doc.child(1).nodeSize;
  const drawn: Drawn = { pages: 2, align: "center", breaks: [{ pos: pageBreak, page: 2 }], labels: [null, 9] };
  editor.registerPlugin(new Plugin<Drawn>({ key: PAGED_KEY, state: { init: () => drawn, apply: (_, value) => value } }));
  const hits = workHits(editor, "čaša");
  expect(hits.map((hit) => hit.note)).toEqual(["Rezultati", "Rasprava, stranica 9"]);
  expect(hits[1]!.label).toBe("Druga čaša.");
  const { doc } = editor.state;
  hits[1]!.run();
  const { from, to } = editor.state.selection;
  expect(doc.textBetween(from, to)).toBe("čaša");
  expect(editor.state.doc).toBe(doc);
});

it("includes numbered captions, cell text and footnotes", () => {
  const editor = open([chapter("Rezultati"),
    { type: "table", attrs: { title: "Tablica 8. Lokalne teme", header: true, stripes: false, landscape: false, rows: [["Ogledni podaci", "1"]] } },
    { type: "paragraph", content: [{ type: "footnote", attrs: { text: "Ogledni izvor" } }] },
    paragraph("Kako pokazuje tablica 1.")]);
  const hits = workHits(editor, "tabl");
  expect(hits.map((hit) => hit.label)).toEqual(["Tablica 1. Lokalne teme", "Kako pokazuje tablica 1."]);
  hits[0]!.run();
  expect(editor.state.doc.nodeAt(editor.state.selection.from)?.type.name).toBe("table");
  expect(workHits(editor, "ogledni").map((hit) => hit.label)).toEqual(["Ogledni podaci", "Ogledni izvor"]);
});

it("bounds results, skips empty queries, and never uses stale positions", () => {
  const editor = open([paragraph("primjer ".repeat(100))]);
  const hits = workHits(editor, "primjer");
  expect(hits).toHaveLength(20);
  expect(new Set(hits.map((hit) => hit.id)).size).toBe(20);
  expect(workHits(editor, " ")).toEqual([]);
  expect(workHits(null, "primjer")).toEqual([]);
  editor.commands.insertContent("Novo ");
  const { selection } = editor.state;
  hits[2]!.run();
  expect(editor.state.selection).toBe(selection);
  editor.destroy();
  expect(workHits(editor, "primjer")).toEqual([]);
});
