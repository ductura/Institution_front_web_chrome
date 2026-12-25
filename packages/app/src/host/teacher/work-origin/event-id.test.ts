import { expect, it } from "vitest";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { momentsOf } from "./moments";
import { gapIds, keyEventIds, namedEvent, pasteIds, sessionIds } from "../../../../../../src/client/event-id";

const min = (h: number, m = 0) => `2026-11-02T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000Z`;
const paste = (h: number, characters: number, m = 0) => ({ at: { from: min(h, m), to: min(h, m) }, characters, origin: "not_observed" as const });
/** The server's own rule: pastes over the threshold in the order of the record, sessions from the break. */
function summary(record: ReturnType<typeof paste>[], over = 200, breakAbove = 30): ProcessSummaryV1 {
  const listed = record.filter((p) => p.characters > over);
  return {
    summaryFormat: "ductus-process-summary-v1", recordState: "complete",
    sessions: { evidenceKind: "observed", breakAboveMinutes: breakAbove, count: breakAbove < 60 ? 2 : 1, items: breakAbove < 60 ? [{ from: min(8), to: min(9) }, { from: min(10), to: min(23) }] : [{ from: min(8), to: min(23) }] },
    pastes: { evidenceKind: "observed", listedAboveCharacters: over, listed, smallerCount: record.length - listed.length },
    gaps: { evidenceKind: "observed", items: [] },
  };
}
const RECORD = [paste(9, 150), paste(10, 900), paste(10, 300), paste(10, 900), paste(11, 250)];
const named = (s: ProcessSummaryV1) => momentsOf(s, null).map((x) => (x.kind === "note" ? "" : x.event!));

it("keeps the name of a paste under both thresholds changed, either way", () => {
  const before = named(summary(RECORD));
  expect(before).toHaveLength(4);
  expect(named(summary(RECORD, 100))).toEqual(expect.arrayContaining(before));
  expect(named(summary(RECORD, 280)).every((id) => before.includes(id))).toBe(true);
  expect(named(summary(RECORD, 200, 90))).toEqual(before);
  expect(named(summary(RECORD, 100, 90))).toEqual(expect.arrayContaining(before));
});

it("keeps every name when the student writes on, and gives a new paste its own", () => {
  const before = named(summary(RECORD)), after = named(summary([...RECORD, paste(11, 250), paste(12, 900)]));
  expect(after).toEqual(expect.arrayContaining(before));
  expect(new Set(after).size).toBe(6);
});

it("tells apart equal and unequal pastes of one segment", () => {
  expect(new Set(pasteIds([paste(10, 900), paste(10, 900), paste(10, 901)])).size).toBe(3);
});

it("names by the server's list and not by the order on screen: 12 pastes, the 2nd and the 10th equal", () => {
  const record = Array.from({ length: 12 }, (_, i) => (i === 1 || i === 9 ? paste(10, 900) : paste(23 - i, 300 + i)));
  const ids = pasteIds(record);
  expect([ids[1], ids[9]]).toEqual([`paste/${min(10)}/${min(10)}/900/0`.toLowerCase(), `paste/${min(10)}/${min(10)}/900/1`.toLowerCase()]);
  const shown = momentsOf(summary(record), null);
  expect(shown.map((x) => x.at)).toEqual(record.map((p) => p.at.from).sort());
  expect(shown.flatMap((x) => (x.kind === "paste" && x.characters === 900 ? [x.event] : []))).toEqual([ids[1], ids[9]]);
});

it("names two gaps of one minute apart, and a gap that ends before it starts", () => {
  const gap = (a: string, b: string) => ({ previousEndedAt: a, nextStartedAt: b });
  const ids = gapIds([gap(min(10, 1), min(10, 1)), gap(min(10, 1), min(10, 1)), gap(min(10, 5), min(10, 1))]);
  expect(new Set(ids).size).toBe(3);
  expect(ids.map((id) => namedEvent(id)?.at)).toEqual([min(10, 1), min(10, 1), min(10, 5)]);
});

it("names a session by its start, so the last one keeps its name while it grows, and splitting one never moves a name", () => {
  const s = (from: string, to: string) => ({ from, to });
  const [first, second] = sessionIds([s(min(8), min(9)), s(min(10), min(11))]);
  expect(sessionIds([s(min(8), min(9)), s(min(10), min(12))])).toEqual([first, second]);
  expect(sessionIds([s(min(8), min(8, 20)), s(min(8, 40), min(9)), s(min(10), min(11))])).toEqual([first, expect.any(String), second]);
  expect(sessionIds([s(min(8), min(11))])).toEqual([first]);
  expect(new Set(sessionIds([s(min(8), min(8)), s(min(8), min(8))])).size).toBe(2);
  expect(second).toMatch(/^[a-z][a-z0-9_.:/-]{0,127}$/u);
  expect(namedEvent(second!)).toEqual({ kind: "session", at: min(10), characters: null });
});

it("makes only names the server takes, and reads them back; an old place in a list says no event", () => {
  const at = { from: min(10), to: min(11) };
  const ids = [...pasteIds([paste(10, 9_007_199_254_740_991)]), ...keyEventIds([{ kind: "import", at }, { kind: "ai-transfer", at }, { kind: "import", at }])];
  for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9_.:/-]{0,127}$/u);
  expect(new Set(ids).size).toBe(4);
  expect(namedEvent(pasteIds([paste(10, 640)])[0]!)).toEqual({ kind: "paste", at: min(10), characters: 640 });
  expect(namedEvent(ids[2]!)).toEqual({ kind: "ai-transfer", at: min(10), characters: null });
  for (const old of ["pastes/0", "sessions/2", "paste-sign/x", "paste/a/b/1/0"]) expect(namedEvent(old)).toBeNull();
});
