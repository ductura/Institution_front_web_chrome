// @vitest-environment jsdom
// ED-POB-117: the paragraph styles of a Word file enter the work with its text. Invented text.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import type { DocxReview, ImportBlock } from "@/client/import";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { insertStyled } from "./insert-styled";
import { mergeStyles, placeStyles } from "./word-styles";

const A = "77777777-7777-4777-8777-00000000000a";
const B = "77777777-7777-4777-8777-00000000000b";
const block = (text: string, type: "paragraph" | "bulletItem" = "paragraph"): ImportBlock => ({ type, children: [{ type: "text", text, marks: [] }] });
const review = (paragraphStyles: unknown[], ...paragraphs: [string, string?][]) => ({
  schemaVersion: 5, sources: [], paragraphStyles,
  nodes: paragraphs.map(([text, style]) => ({ type: "paragraph", ...(style && { style }), children: [{ type: "text", text, marks: [] }] })),
}) as unknown as DocxReview["content"];
const styles = [{ id: A, name: "Istaknuto", align: "center" }, { id: B, name: "Navod", indent: 2 }];

describe("placeStyles", () => {
  it("gives a style only where the two readings agree on the paragraph", () => {
    const content = review(styles, ["Prvi odlomak", A], ["Isti", B], ["Isti"], ["Nestao", A]);
    const blocks = [block("Prvi  odlomak"), block("Isti"), block("Isti"), block("Drugi"), block("Nestao", "bulletItem")];
    expect([...placeStyles(blocks, content)]).toEqual([[0, A], [1, B]]);
  });

  it("guesses nothing when the two sides hold a different number of the same paragraph", () => {
    expect(placeStyles([block("Isti")], review(styles, ["Isti", A], ["Isti"])).size).toBe(0);
  });
});

describe("mergeStyles", () => {
  it("keeps the student's style of the same name, and adds only the styles that are used and valid", () => {
    const own = [{ id: B, name: "istaknuto" }];
    const merged = mergeStyles(own, [...styles, { id: "x", name: "Loš" }], new Set([A, "x"]));
    expect(merged.list).toBeUndefined();
    expect([...merged.target]).toEqual([[A, B]]);
    expect(mergeStyles([], styles, new Set([B])).list).toEqual([styles[1]]);
  });
});

describe("a style name in another Unicode form", () => {
  it("is the student's own style, not a second one the format would refuse", () => {
    const own = [{ id: B, name: "Naglašeno".normalize("NFC") }];
    const merged = mergeStyles(own, [{ id: A, name: "Naglašeno".normalize("NFD") }], new Set([A]));
    expect(merged.list).toBeUndefined();
    expect(merged.target.get(A)).toBe(B);
  });
});

describe("insertStyled", () => {
  let editor: Editor;
  afterEach(() => editor.destroy());
  const sheet = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" } }] } });
  const content = [{ type: "paragraph", content: [{ type: "text", text: "Naslovljeni odlomak" }] }];

  it("writes the style and its definition in one undo step", () => {
    editor = sheet();
    const before = editor.state.doc;
    expect(insertStyled(editor, { content }, [block("Naslovljeni odlomak")], review(styles, ["Naslovljeni odlomak", A]))).toBe(true);
    expect(editor.state.doc.attrs.paragraphStyles).toEqual([styles[0]]);
    expect(editor.state.doc.firstChild!.attrs.style).toBe(A);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.attrs.paragraphStyles).toEqual(before.attrs.paragraphStyles);
    expect(editor.state.doc.textContent).toBe("");
  });

  it("inserts the text alone when there is no review", () => {
    editor = sheet();
    expect(insertStyled(editor, { content }, [block("Naslovljeni odlomak")], undefined)).toBe(true);
    expect(editor.state.doc.attrs.paragraphStyles).toBeNull();
    expect(editor.state.doc.textContent).toBe("Naslovljeni odlomak");
  });
});
