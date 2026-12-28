import { describe, expect, it } from "vitest";

import { nextStep, openRevision, type ReturnedWork, type TaskRow } from "./model";
import { readReturnsByAssignment, type RevisionCall } from "../submission/revision/contract";
import { stubCall } from "../../shared/api-call-stub";

const NOW = Date.parse("2026-11-20T10:00:00Z");
const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(NOW + offsetDays * DAY).toISOString();

const row = (id: string, kind: TaskRow["kind"], dueInDays: number, extra: Partial<TaskRow> = {}): TaskRow => ({
  id, title: `Rad ${id}`, course: "Kolegij X", kind, dueAt: iso(dueInDays), extended: false, originalDueAt: iso(dueInDays),
  typeLabel: "Zadatak", practice: false, submitted: null, extension: null, ...extra,
});
const returned = (dueInDays: number | null, createdDaysAgo = 1): ReturnedWork =>
  ({ dueAt: dueInDays === null ? null : iso(dueInDays), createdAt: iso(-createdDaysAgo) });

describe("IDE-F3-WEB-POCETNA-SLJEDECE nextStep", () => {
  it("leads with an open revision over a passed deadline and a near one", () => {
    const rows = [row("late", "rad", -2), row("soon", "zadatak", 1), row("back", "rad", 30)];
    const step = nextStep({ rows, now: NOW, returns: new Map([["back", returned(5)]]) });
    expect(step).toMatchObject({ reason: "dorada" });
    expect(step?.row.id).toBe("back");
  });

  it("picks the nearest revision deadline, one without a deadline last, the older return on a tie", () => {
    const rows = [row("a", "rad", 9), row("b", "rad", 9), row("c", "rad", 9)];
    const returns = new Map([["a", returned(null, 9)], ["b", returned(4, 1)], ["c", returned(4, 3)]]);
    expect(nextStep({ rows, now: NOW, returns })?.row.id).toBe("c");
    expect(nextStep({ rows: [rows[0]!], now: NOW, returns })?.reason).toBe("dorada");
  });

  it("matches a return to its row whatever the case of the id", () => {
    const step = nextStep({ rows: [row("AB-1", "rad", 3)], now: NOW, returns: new Map([["ab-1", returned(2)]]) });
    expect(step?.reason).toBe("dorada");
  });

  it("counts a return on a submitted work only when the work was handed in before it", () => {
    const back = returned(3, 1);
    expect(openRevision(row("x", "predano", 3, { submitted: { submittedAt: iso(-2), afterDeadline: false } }), back)).toBe(true);
    expect(openRevision(row("x", "predano", 3, { submitted: { submittedAt: iso(0), afterDeadline: false } }), back)).toBe(false);
    expect(openRevision(row("x", "predano", 3), back)).toBe(false);
    expect(openRevision(row("x", "rad", 3), undefined)).toBe(false);
  });

  it("claims no revision for a row whose state is not known, even with a return (it may be handed in again)", () => {
    const rows = [row("u", "zadatak", 20, { unknown: true })];
    const returns = new Map([["u", returned(2)]]);
    expect(openRevision(rows[0]!, returns.get("u"))).toBe(false);
    expect(nextStep({ rows, now: NOW, returns })).toMatchObject({ reason: "kasnije" });
  });

  it("keeps a known open row whose deadline does not parse apart from the unknown state", () => {
    const odd = row("odd", "rad", 0, { dueAt: "nije datum" });
    expect(nextStep({ rows: [odd], now: NOW })).toMatchObject({ reason: "otvoreno" });
    expect(nextStep({ rows: [odd, row("u", "zadatak", -1, { unknown: true })], now: NOW })?.reason).toBe("nepoznato");
  });

  it("claims no revision while the returns are not known", () => {
    expect(nextStep({ rows: [row("a", "rad", 20)], now: NOW, returns: null })?.reason).toBe("kasnije");
  });

  it("then leads with the most recently passed deadline of known open work", () => {
    const rows = [row("old", "rad", -10), row("recent", "zadatak", -1), row("soon", "rad", 1), row("done", "predano", -3)];
    const step = nextStep({ rows, now: NOW });
    expect(step).toMatchObject({ reason: "rokProsao", row: { id: "recent" } });
  });

  it("never treats a row of unknown state as late", () => {
    const rows = [row("u", "zadatak", -1, { unknown: true }), row("later", "rad", 40)];
    expect(nextStep({ rows, now: NOW })?.row.id).toBe("later");
    expect(nextStep({ rows: [rows[0]!], now: NOW })).toMatchObject({ reason: "nepoznato" });
  });

  it("takes the nearest deadline within SOON_DAYS, whatever its kind", () => {
    const rows = [row("far", "rad", 12), row("near", "obavijest", 2), row("mid", "rad", 5)];
    expect(nextStep({ rows, now: NOW })).toMatchObject({ reason: "uskoro", row: { id: "near" } });
  });

  it("takes a later deadline when none is near, and nothing when everything is handed in or there is nothing", () => {
    expect(nextStep({ rows: [row("later", "rad", 30), row("sooner", "rad", 20)], now: NOW })).toMatchObject({ reason: "kasnije", row: { id: "sooner" } });
    expect(nextStep({ rows: [row("d", "predano", -3)], now: NOW })).toBeNull();
    expect(nextStep({ rows: [], now: NOW })).toBeNull();
  });
});

describe("IDE-F3-WEB-POCETNA-SLJEDECE reads", () => {
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  it("keeps the newest return of each assignment, and reads a failed call as unknown", async () => {
    const page = { notifications: [
      { id: id(1), targetId: id(7).toUpperCase(), documentId: id(2), comment: "Dopuni.", revisionDueAt: null, createdAt: "2026-11-10T10:00:00.000Z", readAt: null },
      { id: id(3), targetId: id(7), documentId: id(2), comment: "Opet.", revisionDueAt: "2026-11-25T10:00:00.000Z", createdAt: "2026-11-15T10:00:00.000Z", readAt: null },
    ], nextBefore: null };
    const map = await readReturnsByAssignment(stubCall<RevisionCall>(async () => ({ ok: true, status: 200, body: page })));
    expect(map?.get(id(7))).toEqual({ dueAt: "2026-11-25T10:00:00.000Z", createdAt: "2026-11-15T10:00:00.000Z", comment: "Opet." });
    expect(await readReturnsByAssignment(async () => ({ ok: false, status: 503, code: "unavailable" }))).toBeNull();
    expect(await readReturnsByAssignment(stubCall<RevisionCall>(async () => ({ ok: true, status: 200, body: { nope: 1 } })))).toBeNull();
  });
});
