import { describe, expect, it } from "vitest";

import { applyServerRead, begin, confirmRead, settleArchive, settleMute, START, viewOf, type ArchiveModel, type ReadStart } from "./archive-model";
import type { InboxItem, InboxRead } from "./inbox";

// Invented identifiers only.
const ID = "00000000-0000-4000-8000-000000003001";
const OTHER = "00000000-0000-4000-8000-000000003002";
const line = (id: string, archivedAt: string | null = null): InboxItem => ({
  id, kind: "comment_posted", targetId: "a5000000-0000-4000-8000-000000000001", createdAt: "2026-12-04T08:00:00.000Z",
  readAt: null, archivedAt, snoozedUntil: null, archivable: true, studentId: null, studentName: null, courseId: null,
});
const page = (...items: InboxItem[]): InboxRead => ({ kind: "available", items, nextBefore: null });
const empty: InboxRead = { kind: "available", items: [], nextBefore: null };
const ARCHIVED = { archivedAt: "2026-12-04T09:00:00.000Z", snoozedUntil: null };
const RESTORED = { archivedAt: null, snoozedUntil: null };

let tickets = 100;
const startRead = (m: ArchiveModel): ReadStart => ({ since: m.version, ticket: (tickets += 1) });
const read = (m: ArchiveModel, start: ReadStart, items: InboxItem[], muted: readonly string[] | null = []) => applyServerRead(m, start, page(...items), empty, empty, muted);
const loaded = (items: InboxItem[] = [line(ID)], muted: string[] = []) => read(START, startRead(START), items, muted);
const archivedOf = (m: ArchiveModel, id = ID) => viewOf(m).items.find((n) => n.id === id)?.archivedAt ?? null;

describe("archive model: confirmed + pending, ordered by version", () => {
  it("shows a change at once and keeps it when the server confirms it", () => {
    let m = begin(loaded(), 1, { kind: "archive", id: ID, fields: ARCHIVED });
    expect(archivedOf(m)).toBe(ARCHIVED.archivedAt);
    expect(m.confirmed.items[0]?.archivedAt).toBeNull();
    m = settleArchive(m, 1, true);
    expect(m.pending).toEqual([]);
    expect(m.confirmed.items[0]?.archivedAt).toBe(ARCHIVED.archivedAt);
  });

  it("drops what a read started before a confirmed archive brings for that line, but takes its other lines", () => {
    let m = loaded();
    const stale = startRead(m);
    m = settleArchive(begin(m, 1, { kind: "archive", id: ID, fields: ARCHIVED }), 1, true);
    m = read(m, stale, [line(ID), line(OTHER)]);
    expect(archivedOf(m)).toBe(ARCHIVED.archivedAt);
    expect(viewOf(m).items.map((n) => n.id)).toEqual([ID, OTHER]);
  });

  it("takes a read that started after the confirmation as the server's word", () => {
    let m = settleArchive(begin(loaded(), 1, { kind: "archive", id: ID, fields: ARCHIVED }), 1, true);
    m = read(m, startRead(m), [line(ID)]);
    expect(archivedOf(m)).toBeNull();
    expect(m.local.size).toBe(0);
  });

  it("drops a read that started before a read already applied", () => {
    let m = loaded();
    const older = startRead(m);
    const newer = startRead(m);
    m = read(m, newer, [line(ID, ARCHIVED.archivedAt)]);
    m = read(m, older, [line(ID)]);
    expect(archivedOf(m)).toBe(ARCHIVED.archivedAt);
  });

  it("goes back to the last confirmed state when both archive and its undo fail", () => {
    let m = begin(loaded(), 1, { kind: "archive", id: ID, fields: ARCHIVED });
    m = begin(m, 2, { kind: "archive", id: ID, fields: RESTORED });
    expect(archivedOf(m)).toBeNull();
    m = settleArchive(m, 1, false);
    expect(archivedOf(m)).toBeNull();
    m = settleArchive(m, 2, false);
    expect(archivedOf(m)).toBeNull();
    expect(m.pending).toEqual([]);
  });

  it("keeps the archive when it succeeds and only its undo fails", () => {
    let m = begin(begin(loaded(), 1, { kind: "archive", id: ID, fields: ARCHIVED }), 2, { kind: "archive", id: ID, fields: RESTORED });
    m = settleArchive(m, 1, true);
    expect(archivedOf(m)).toBeNull();
    m = settleArchive(m, 2, false);
    expect(archivedOf(m)).toBe(ARCHIVED.archivedAt);
  });

  it("keeps a waiting change on top of a read that lands meanwhile", () => {
    let m = begin(loaded(), 1, { kind: "archive", id: ID, fields: ARCHIVED });
    m = read(m, startRead(m), [line(ID)]);
    expect(archivedOf(m)).toBe(ARCHIVED.archivedAt);
  });

  it("applies two quick mutes in order and keeps the server's last set", () => {
    let m = begin(loaded(), 1, { kind: "mute", server: "comment_posted", muted: true });
    m = begin(m, 2, { kind: "mute", server: "assignment_version", muted: true });
    expect(viewOf(m).muted).toEqual(["comment_posted", "assignment_version"]);
    m = settleMute(m, 1, ["comment_posted"]);
    expect(viewOf(m).muted).toEqual(["comment_posted", "assignment_version"]);
    m = settleMute(m, 2, ["comment_posted", "assignment_version"]);
    expect(viewOf(m).muted).toEqual(["comment_posted", "assignment_version"]);
  });

  it("shows an undo while the first PUT waits, and the failed first PUT does not bring the mute back", () => {
    let m = begin(loaded(), 1, { kind: "mute", server: "comment_posted", muted: true });
    m = begin(m, 2, { kind: "mute", server: "comment_posted", muted: false });
    expect(viewOf(m).muted).toEqual([]);
    m = settleMute(m, 1, null);
    expect(viewOf(m).muted).toEqual([]);
    m = settleMute(m, 2, []);
    expect(viewOf(m).muted).toEqual([]);
  });

  it("keeps the muted kinds confirmed after a read started, and the last confirmed set when the read fails", () => {
    let m = loaded([line(ID)], ["course_handover"]);
    const stale = startRead(m);
    m = settleMute(begin(m, 1, { kind: "mute", server: "comment_posted", muted: true }), 1, ["course_handover", "comment_posted"]);
    m = read(m, stale, [line(ID)], ["course_handover"]);
    expect(viewOf(m).muted).toEqual(["course_handover", "comment_posted"]);
    m = read(m, startRead(m), [line(ID)], null);
    expect(viewOf(m).muted).toEqual(["course_handover", "comment_posted"]);
    m = read(m, startRead(m), [line(ID)], []);
    expect(viewOf(m).muted).toEqual([]);
  });

  it("keeps a confirmed mark of reading over a read that started before it", () => {
    let m = loaded();
    const stale = startRead(m);
    m = confirmRead(m, ID, "2026-12-04T10:00:00.000Z");
    m = read(m, stale, [line(ID)]);
    expect(viewOf(m).items[0]?.readAt).toBe("2026-12-04T10:00:00.000Z");
  });

  it("ignores a settle of a ticket it does not know", () => {
    const m = loaded();
    expect(settleArchive(m, 9, true)).toEqual({ ...m, pending: [] });
  });
});
