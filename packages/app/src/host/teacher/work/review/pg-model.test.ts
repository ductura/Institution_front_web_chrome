import { describe, expect, it } from "vitest";

import { summaryNotes, pasteNoteIds } from "../../../shared/work-review/summary-notes.fixture";
import type { CommentThread } from "../../../../../../../src/client/comments";
import { readOfParts } from "../../../shared/provenance/composition-parts";
import type { OriginComposition } from "../../../shared/provenance/origin";
import { compositionRows, givenRows, hasUnknown, importantPlaces, noteRows, seenComments, seenText } from "./pg-model";

const composition = (parts: { kind: string; percent: number }[]): OriginComposition => {
  const read = readOfParts(parts);
  if (read.kind !== "ready") throw new Error("expected a composition");
  return read.composition;
};
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 0, items: [] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [
    { at: { from: "2026-11-10T09:40:00.000Z", to: "2026-11-10T09:40:00.000Z" }, characters: 420, origin: "not_observed" },
  ] },
  gaps: { evidenceKind: "observed", items: [{ previousEndedAt: "2026-11-09T10:00:00.000Z", nextStartedAt: "2026-11-09T12:00:00.000Z" }] },
  recordState: "has_gaps",
} as never;

describe("PG-3 compositionRows", () => {
  it("gives every kind with a share its own row, with what it means and what it does not, and „nije dokaz autorstva”", () => {
    const rows = compositionRows(composition([
      { kind: "typed", percent: 70 }, { kind: "assistant_inserted", percent: 10 }, { kind: "assistant_match", percent: 8 },
      { kind: "pasted_unknown", percent: 12 },
    ]));
    expect(rows.map((r) => r.kind)).toEqual(["typed", "assistant_inserted", "assistant_match", "pasted_unknown"]);
    for (const row of rows) {
      expect(row.share).toContain("nije dokaz autorstva");
      expect(row.share).toMatch(/^\d+ % svih zabilježenih unosa u radu, /);
      expect(row.means).not.toBe("");
      expect(row.notMeans).not.toBe("");
    }
    expect(rows[2]!.notMeans).toContain("Ništa ne govori o autorstvu");
  });

  it("leaves out a kind without a share and flags unknown origin", () => {
    const c = composition([{ kind: "typed", percent: 100 }]);
    expect(compositionRows(c)).toHaveLength(1);
    expect(hasUnknown(c)).toBe(false);
    expect(hasUnknown(composition([{ kind: "typed", percent: 90 }, { kind: "pasted_unknown", percent: 10 }]))).toBe(true);
  });
});

describe("PG-5 importantPlaces", () => {
  it("lists pastes, gaps and transfers in time order", () => {
    const places = importantPlaces(SUMMARY, { activeEditingMinutes: 5, keyEvents: [{ kind: "ai-transfer", at: { from: "2026-11-10T09:10:00.000Z", to: "2026-11-10T09:10:00.000Z" } }] });
    expect(places.map((p) => p.key)).toEqual(["gap:0", "event:0", "paste:0"]);
    expect(places[2]!.what).toBe("Lijepljenje, 420 znakova");
  });
  it("preserves each source's order when twelve pastes and transfers share a minute", () => {
    const at = { from: "2026-11-10T09:40:00.000Z", to: "2026-11-10T09:40:00.000Z" };
    const listed = Array.from({ length: 12 }, (_, i) => ({ at, characters: 201 + i, origin: "not_observed" as const }));
    const summary: Parameters<typeof importantPlaces>[0] = SUMMARY;
    const keyEvents = listed.map(() => ({ kind: "ai-transfer" as const, at }));
    const places = importantPlaces({ ...summary, pastes: { ...summary.pastes, listed } }, { activeEditingMinutes: 5, keyEvents });
    for (const source of ["paste", "event"]) {
      expect(places.filter(p => p.key.startsWith(source + ":")).map(p => p.key)).toEqual(listed.map((_, i) => `${source}:${i}`));
    }
  });
  it("is empty for a record with nothing to note, and works without details", () => {
    const empty = { ...(SUMMARY as object), pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] }, gaps: { evidenceKind: "observed", items: [] } } as never;
    expect(importantPlaces(empty, null)).toEqual([]);
    expect(importantPlaces(SUMMARY, null)).toHaveLength(2);
  });
});

describe("PG-7 noteRows", () => {
  it("names the student reference only for the matching receipt, without treating it as a finding", () => {
    const notes = [{ id: "n", eventId: "summary/v1/3/sessions", text: "Dva dijela iste sesije.", kind: "dispute", createdWindow: "2026-11-11T10:00:00.000Z" }] as const;
    expect(noteRows(notes, undefined, 3)[0]?.event).toBe("Student upućuje na stavku „Broj sesija (verzija 3)”.");
    expect(noteRows(notes, undefined, 4)[0]?.event).toContain("Ne može se povezati");
    expect(noteRows(notes)[0]?.event).not.toContain("Broj sesija");
  });

  it("uses the original section and position independent of note order, with the same order per event as the student", () => {
    const notes = summaryNotes;
    const rows = noteRows(notes);
    expect(rows.map((r) => r.event)).toEqual(["Lijepljenje 8", "Sesija 2", "Praznina u zapisu 1", "Lijepljenje 8"]);
    expect(rows.map((r) => r.key)).toEqual(notes.map((n) => n.id));
    expect(rows.filter((r) => r.event === "Lijepljenje 8").map((r) => r.key)).toEqual(pasteNoteIds);
    expect(noteRows([...notes].reverse()).map((r) => r.event)).toEqual(rows.map((r) => r.event).reverse());
  });

  it("does not interpret other versions, ambiguous positions, private keys or invalid indexes", () => {
    const ids = ["v2/pastes/3", "sessions/01", "gaps/-1", "pastes/9007199254740991", "test@example.invalid", "sessions/01"];
    const rows = noteRows(ids.map((eventId, i) => ({
      id: String(i), eventId, kind: "dispute", text: "Ogledno", createdWindow: "2026-11-11T10:00:00.000Z",
    })));
    expect(rows.map((r) => r.event)).toEqual([1, 2, 3, 4, 5, 2].map((n) => `Događaj ${n}`));
  });

  it("names the kind and keeps the server's order", () => {
    const rows = noteRows([
      { id: "a", eventId: "e1", kind: "dispute", text: "Ogledno objašnjenje.", createdWindow: "2026-11-11T10:00:00.000Z" },
      { id: "b", eventId: "e2", kind: "supplement", text: "Ogledna dopuna.", createdWindow: "2026-11-10T10:00:00.000Z" },
    ]);
    expect(rows.map((r) => r.key)).toEqual(["a", "b"]);
    expect(rows[0]!.head.startsWith("Prigovor")).toBe(true);
    expect(rows[1]!.head.startsWith("Dopuna")).toBe(true);
    expect(rows.map((r) => r.event)).toEqual(["Događaj 1", "Događaj 2"]);
  });
});

describe("PG-9 givenRows", () => {
  const threads: CommentThread[] = [{ id: "t1", number: 1, state: "open", anchor: null, revision: 1, comments: [
    { id: "c1", role: "teacher", isOwn: true, body: "Ogledni komentar.", createdWindow: "2026-11-12T10:00:00.000Z", deletedWindow: null },
    { id: "c2", role: "student", isOwn: false, body: null, createdWindow: "2026-11-13T10:00:00.000Z", deletedWindow: "2026-11-13T11:00:00.000Z" },
  ] }];
  it("merges published comments and drafts by time and marks a draft as not published", () => {
    const rows = givenRows(threads, [
      { id: "d1", body: "Nacrt.", state: "draft", savedAt: "2026-11-12T12:00:00.000Z" },
      { id: "d2", body: "Već objavljeno.", state: "published", savedAt: "2026-11-12T09:00:00.000Z" },
    ]);
    expect(rows.map((r) => [r.key, r.state])).toEqual([["c:c1", "published"], ["d:d1", "draft"], ["c:c2", "student"]]);
    expect(rows[2]!.deleted).toBe(true);
    expect(rows[2]!.what).toBe("Student je obrisao ovaj odgovor.");
    expect(rows[2]!.state).toBe("student");
    expect(rows[0]!.who).toBe("Vaš komentar");
  });
  it("does not call the comment of another teacher or mentor the viewer's own", () => {
    const other: CommentThread[] = [{ ...threads[0]!, comments: [{ ...threads[0]!.comments[0]!, isOwn: false }] }];
    expect(givenRows(other, [])[0]!.who).toBe("Komentar nastavnika");
  });
});

describe("PG-9 seenText", () => {
  const th: CommentThread[] = [{ id: "t1", number: 1, state: "open", anchor: null, revision: 1, comments: [
    { id: "c1", role: "teacher", isOwn: true, body: "Ogledni komentar.", createdWindow: "2026-11-12T10:00:00.000Z", deletedWindow: null },
    { id: "c2", role: "teacher", isOwn: false, body: "Kolegin komentar.", createdWindow: "2026-11-12T11:00:00.000Z", deletedWindow: null },
    { id: "c3", role: "student", isOwn: false, body: "Odgovor.", createdWindow: "2026-11-12T12:00:00.000Z", deletedWindow: null },
  ] }];
  const rows = givenRows(th, [{ id: "d1", body: "Nacrt.", state: "draft", savedAt: "2026-11-12T13:00:00.000Z" }]);
  const seen = seenComments([{ kind: "comment", id: "c1", firstSeenAt: "2026-11-12T11:30:00.000Z" }, { kind: "message", id: "c2", firstSeenAt: "2026-11-12T11:31:00.000Z" }]);
  it("only own published comments get a line; others and drafts get none", () => {
    expect(seenText(rows[0]!, seen)).toContain("Student je vidio,");
    expect(seenText(rows[1]!, seen)).toBeNull();
    expect(seenText(rows[2]!, seen)).toBeNull();
    expect(seenText(rows[3]!, seen)).toBeNull();
  });
  it("no record is „još nije otvorio”; a missing read gives no line", () => {
    expect(seenText(rows[0]!, new Map())).toBe("Student još nije otvorio");
    expect(seenText(rows[0]!, null)).toBeNull();
  });
});
