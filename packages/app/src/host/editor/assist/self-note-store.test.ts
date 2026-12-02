import { describe, expect, it } from "vitest";

import { cardsKey, loadSelfNote, notesKey, parseNotes, saveSelfNote, type NoteStorage } from "./work-notes";

const fake = (): NoteStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe("self note from the status bar (S1)", () => {
  it("writes under the cards' key, where ResumeCard reads it", () => {
    const s = fake();
    expect(saveSelfNote(s, "w1", "sutra: 2.2")).toBe(true);
    expect(loadSelfNote(s, "w1")).toBe("sutra: 2.2");
    expect(s.data.has(notesKey("w1"))).toBe(false);
    expect(s.data.has(cardsKey("w1"))).toBe(true);
  });
  it("keeps the stopping place and goals of the same record", () => {
    const s = fake();
    s.data.set(cardsKey("w1"), JSON.stringify({ lastChapterId: "h2", targets: { h2: 500 }, selfNote: "a" }));
    saveSelfNote(s, "w1", "b");
    const own = parseNotes(s.data.get(cardsKey("w1")));
    expect(own).toMatchObject({ lastChapterId: "h2", targets: { h2: 500 }, selfNote: "b" });
  });
  it("an empty text deletes the note, no storage says false", () => {
    const s = fake();
    saveSelfNote(s, "w1", "x");
    saveSelfNote(s, "w1", "");
    expect(loadSelfNote(s, "w1")).toBe("");
    expect(saveSelfNote(null, "w1", "x")).toBe(false);
  });
});
