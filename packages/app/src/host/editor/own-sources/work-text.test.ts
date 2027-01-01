import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { expect, it } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { findNow, withoutReferences, workTexts } from "./work-text";

const schema = getSchema(createEditorExtensionsV2());
const text = (t: string) => ({ type: "text", text: t });
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const documentOf = (...content: unknown[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content });

it("reads paragraphs and list items before the list of references, with their place in the document", () => {
  const doc = documentOf(
    { type: "heading", attrs: { level: 1 }, content: [text("Uvod")] },
    p(text("Prvi "), { type: "citation", attrs: { sourceId: "00000000-0000-4000-8000-000000000001" } }, text("odlomak.")),
    { type: "quote", content: [text("navod")] },
    { type: "bulletItem", content: [text("stavka")] },
    p(),
    { type: "heading", attrs: { level: 1 }, content: [text("Literatura")] },
    p(text("Ogledni autor (2020).")),
  );
  const texts = workTexts(doc);
  expect(texts.map((x) => x.text.trim())).toEqual(["Prvi  odlomak.", "stavka"]);
  const [first] = texts;
  const at = first!.pos + 1 + first!.text.indexOf("odlomak");
  expect(doc.textBetween(at, at + 7)).toBe("odlomak");
});

it("blanks out references and numbers of tables without moving the rest", () => {
  const before = "Tablica 3 pokazuje 42 kW (Horvat, 2020, str. 14) i 7 mm [12, 14], na str. 9.";
  const after = withoutReferences(before);
  expect(after).toHaveLength(before.length);
  expect(after.match(/\d+/g)).toEqual(["42", "7"]);
  expect(after.indexOf("42")).toBe(before.indexOf("42"));
});

it("finds the text after an edit before it, after a move, and says when it is gone", () => {
  const doc = documentOf(p(text("Prvi odlomak.")), p(text("Voda teče mirno.")));
  const [, second] = workTexts(doc);
  const shown = (d: typeof doc, from = 0) => { const r = findNow(d, second!.pos, from, "Voda teče"); return r && d.textBetween(r.from, r.to); };
  expect(shown(doc)).toBe("Voda teče");
  const state = EditorState.create({ doc });
  expect(shown(state.apply(state.tr.insertText("Dodano. ", 1)).doc)).toBe("Voda teče");
  expect(shown(state.apply(state.tr.insertText("Mirna ", second!.pos + 1)).doc)).toBe("Voda teče");
  expect(shown(documentOf(p(text("Voda teče mirno.")), p(text("Prvi odlomak."))))).toBe("Voda teče");
  expect(shown(state.apply(state.tr.insertText("Rijeka", second!.pos + 1, second!.pos + 5)).doc)).toBeNull();
});
