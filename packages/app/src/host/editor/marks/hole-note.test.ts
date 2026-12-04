// ED-CIJELI (r.525): the note beside a "Za provjeru" mark is kept on this device. Invented text; a map stands in for storage.
import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { EditorState } from "@tiptap/pm/state";

import { canKeepHoleNote, clearHoleNote, hasHoleNotes, holeContext, holeMoves, isOpenableLink, moveHoleNotes, readHoleNote, saveHoleNote } from "./hole-note";
import { allPlaces } from "./marks-model";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "inline*", group: "block" }, text: { group: "inline" } } });
const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Broj sati iznosi [?] prema planu.")])]);
const hole = allPlaces(doc, []).find((p) => p.kind === "hole")!;

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
}

describe("hole note", () => {
  it("keeps a note with its link per work and reads it back by the context of the hole", () => {
    const store = memory();
    const ctx = holeContext(doc, hole);
    expect(ctx).toContain("[?]");
    expect(readHoleNote(store, "w1", ctx)).toEqual({ note: "", link: "" });
    expect(saveHoleNote(store, "w1", ctx, { note: " provjeriti sate ", link: "https://example.test/x" })).toBe(true);
    expect(readHoleNote(store, "w1", ctx)).toEqual({ note: "provjeriti sate", link: "https://example.test/x" });
    expect(readHoleNote(store, "w2", ctx)).toEqual({ note: "", link: "" });
  });

  it("removes the note when it is emptied or the mark is checked", () => {
    const store = memory();
    const ctx = holeContext(doc, hole);
    saveHoleNote(store, "w1", ctx, { note: "a", link: "" });
    saveHoleNote(store, "w1", ctx, { note: " ", link: "" });
    expect(store.getItem("ductura.editor.hole-notes:w1")).toBe("{}");
    saveHoleNote(store, "w1", ctx, { note: "b", link: "" });
    clearHoleNote(store, "w1", ctx);
    expect(readHoleNote(store, "w1", ctx).note).toBe("");
  });

  it("is honest when there is no store or it refuses", () => {
    expect(canKeepHoleNote(null)).toBe(false);
    expect(saveHoleNote(null, "w1", "c", { note: "a", link: "" })).toBe(false);
    const full = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(saveHoleNote(full, "w1", "c", { note: "a", link: "" })).toBe(false);
    expect(readHoleNote({ getItem: () => "not json" }, "w1", "c")).toEqual({ note: "", link: "" });
  });

  it("opens only http and https links", () => {
    expect(isOpenableLink("https://example.test")).toBe(true);
    expect(isOpenableLink("javascript:alert(1)")).toBe(false);
    expect(isOpenableLink("Kurikulum, str. 12")).toBe(false);
  });
  it("keeps the note when the sentence before the hole is revised (review thread)", () => {
    const store = memory();
    expect(hasHoleNotes(store, "w1")).toBe(false);
    saveHoleNote(store, "w1", holeContext(doc, hole), { note: "Provjeriti u planu", link: "" });
    const tr = EditorState.create({ doc }).tr.insertText("Ukupan b", 1, 2);
    expect(hasHoleNotes(store, "w1")).toBe(true);
    expect(moveHoleNotes(store, "w1", holeMoves(doc, tr.doc, tr.mapping))).toBe(true);
    const after = allPlaces(tr.doc, []).find((p) => p.kind === "hole")!;
    expect(tr.doc.textContent.startsWith("Ukupan broj sati")).toBe(true);
    expect(readHoleNote(store, "w1", holeContext(tr.doc, after))).toEqual({ note: "Provjeriti u planu", link: "" });
    expect(readHoleNote(store, "w1", holeContext(doc, hole))).toEqual({ note: "", link: "" });
  });

  it("moves nothing for a hole the edit removed", () => {
    const tr = EditorState.create({ doc }).tr.delete(hole.from, hole.to);
    expect(holeMoves(doc, tr.doc, tr.mapping)).toEqual([]);
  });});
