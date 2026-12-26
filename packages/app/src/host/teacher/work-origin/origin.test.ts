import { describe, expect, it } from "vitest";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { placeRanges, type OriginRange } from "../../shared/provenance/marked-text";
import { chaptersOf, paragraphsBy } from "./chapters";
import { dayOf, momentsOf, unlistedOf } from "./moments";

// Invented text only.
const head = (id: string, level: number, text: string) => ({ id, heading: true, level, text });
const para = (id: string, text: string) => ({ id, heading: false, text });
const range = (blockId: string, start: number, end: number, kind: OriginRange["kind"]): OriginRange => ({ blockId, start, end, kind, segmentRef: null });

describe("chaptersOf", () => {
  const text = placeRanges(3, [
    head("n", 1, "Ogledni rad"), para("u", "Uvodna napomena."),
    head("a", 2, "1. Uvod"), para("p1", "Prva rečenica. Druga."), para("p0", "  "),
    head("a1", 3, "1.1. Cilj"), para("p2", "Cilj rada."),
    head("b", 2, "2. Metoda"), para("p3", "Uvezeno i 🙂."),
    head("c", 2, "Literatura"),
  ], [range("p1", 0, 5, "typed"), range("p1", 5, 14, "pasted_known"), range("p1", 14, 21, "pasted_unknown"), range("p2", 0, 10, "assistant_match"), range("p3", 0, 12, "imported_file")]);

  it("stands the chapters on the first level with more than one heading; a subheading and an empty chapter are no row", () => {
    expect(chaptersOf(text).map((c) => [c.title, c.paragraphs.map((p) => p.id), c.words])).toEqual([
      ["Ogledni rad", ["u"], 2], ["1. Uvod", ["p1", "p2"], 5], ["2. Metoda", ["p3"], 3],
    ]);
  });

  it("joins neighbouring pieces of one way, counts characters as the record does, and leaves unrecorded text unrecorded", () => {
    const [first, intro, method] = chaptersOf(text);
    expect(first!.paragraphs[0]!.pieces).toEqual([{ way: "none", size: 16 }]);
    expect(intro!.paragraphs[0]!.pieces).toEqual([{ way: "type", size: 5 }, { way: "paste", size: 16 }]);
    expect(method!.paragraphs[0]!.pieces).toEqual([{ way: "import", size: 12 }]);
  });

  it("counts paragraphs, not ranges, and never the typed ones (D-127)", () => {
    expect([...paragraphsBy(chaptersOf(text))]).toEqual([["none", 1], ["paste", 1], ["assistant", 1], ["import", 1]]);
  });

  it("gives one untitled chapter to a work without headings and none to an empty one", () => {
    expect(chaptersOf(placeRanges(1, [para("p", "Samo tekst.")], [])).map((c) => c.title)).toEqual([null]);
    expect(chaptersOf(placeRanges(1, [], []))).toEqual([]);
  });
});

describe("momentsOf", () => {
  const summary = {
    sessions: { items: [{ from: "2026-11-02T09:00:00.000Z", to: "2026-11-02T11:00:00.000Z" }, { from: "2026-11-11T17:00:00.000Z", to: "2026-11-11T19:00:00.000Z" }] },
    pastes: { smallerCount: 2, listedAboveCharacters: 200, listed: [{ at: { from: "2026-11-11T18:00:00.000Z", to: "2026-11-11T18:00:00.000Z" }, characters: 900 }] },
    gaps: { items: [{ previousEndedAt: "2026-11-12T10:00:00.000Z", nextStartedAt: "2026-11-12T12:00:00.000Z" }] },
  } as unknown as ProcessSummaryV1;

  it("puts pastes, imports, transfers, gaps and the student's notes in order of time", () => {
    const at = (iso: string) => ({ from: iso, to: iso });
    const details = { activeEditingMinutes: 1, keyEvents: [{ kind: "ai-transfer" as const, at: at("2026-11-13T10:00:00.000Z") }, { kind: "import" as const, at: at("2026-11-02T10:00:00.000Z") }] };
    const notes = [{ id: "n", text: "Bilješke s predavanja.", createdAt: "2026-11-14T10:00:00.000Z" }];
    expect(momentsOf(summary, details, notes).map((x) => x.kind)).toEqual(["import", "paste", "gap", "assistant", "note"]);
  });

  it("keeps what was read when the details and the notes were not", () => {
    expect(momentsOf(summary, null).map((x) => x.kind)).toEqual(["paste", "gap"]);
  });

  it("numbers a moment by its session, and says what was not read", () => {
    expect(momentsOf(summary, null).map((x) => (x.kind === "note" ? "note" : x.session))).toEqual([2, null]);
    expect(unlistedOf(summary, null, [])).toEqual({ details: true, notes: false, smaller: { count: 2, below: 200 } });
    expect(unlistedOf(summary, { activeEditingMinutes: 1, keyEvents: [] }, undefined)).toMatchObject({ details: false, notes: true });
  });

  it("gives the day in Zagreb time", () => {
    expect(dayOf("2026-11-01T23:30:00.000Z")).toBe("2. 11.");
    expect(dayOf("nije vrijeme")).toBe("");
  });
});
