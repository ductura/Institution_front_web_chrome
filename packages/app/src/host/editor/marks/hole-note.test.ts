// ED-CIJELI (r.525): the note beside a "Za provjeru" mark is kept on this device. Invented text; a map stands in for storage.
import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { canKeepHoleNote, clearHoleNote, holeContext, isOpenableLink, readHoleNote, saveHoleNote } from "./hole-note";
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
});
