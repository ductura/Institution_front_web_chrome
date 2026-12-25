// A record of eleven sessions over a month: typing, changes, pastes, an import, a transfer from the assistant, an accepted
// suggestion and a restored version. Every word is invented filler; nothing of a real work or person.
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit, type V4RecordedEdit } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import type { ReplayFixture } from "./replay-annotations";

/** Day, start, minutes, words: typed, put in otherwise (and how), written over, taken out. */
type Plan = { at: string; minutes: number; type: number; put?: ["paste" | "unattributed", number]; over?: number; out?: number };
const PLANS: readonly Plan[] = [
  { at: "2026-11-02T10:00", minutes: 80, type: 210, over: 10, out: 14 },
  { at: "2026-11-04T17:00", minutes: 110, type: 250, over: 20, out: 9 },
  { at: "2026-11-07T09:00", minutes: 25, type: 20, put: ["unattributed", 110], out: 4 },
  { at: "2026-11-11T18:00", minutes: 105, type: 220, put: ["paste", 90], over: 30, out: 22 },
  { at: "2026-11-12T18:00", minutes: 60, type: 120, over: 25, out: 12 },
  { at: "2026-11-17T16:00", minutes: 95, type: 180, put: ["unattributed", 80], over: 30, out: 24 },
  { at: "2026-11-20T12:00", minutes: 30, type: 25, over: 20, out: 18 },
  { at: "2026-11-23T10:00", minutes: 85, type: 80, over: 60, out: 50 },
  { at: "2026-11-27T19:00", minutes: 70, type: 60, put: ["paste", 85], over: 15, out: 15 },
  { at: "2026-12-01T20:00", minutes: 75, type: 40, put: ["unattributed", 30], over: 40, out: 28 },
  { at: "2026-12-04T09:00", minutes: 25, type: 15, over: 12, out: 7 },
];

let next = 0;
const filler = (n: number) => Array.from({ length: n }, () => `izmisljena${(next += 1).toString(36)}`).join(" ");
const typed = (n: number): V4Edit => (state) => state.tr.insertText(` ${filler(n)}`, state.doc.content.size - 1);
/** The last `n` words of the text; `with` new ones in their place. */
const tail = (n: number, words: number): V4RecordedEdit => (state) => {
  const end = state.doc.content.size - 1;
  const text = state.doc.textBetween(1, end);
  const from = end - text.split(" ").slice(-n).join(" ").length - 1;
  return words === 0 ? state.tr.delete(from, end) : state.tr.insertText(` ${filler(words)}`, from, end);
};

export async function overviewReplay() {
  next = 0;
  const built = await buildRecordV4(PLANS.flatMap((p, i): V4RecordedEdit[][] => {
    // The words taken out are of the session before, so they count as gone and not as never written.
    const first: V4RecordedEdit[] = [...(i > 0 && p.out ? [tail(p.out, 0)] : []), ...(p.over && i > 0 ? [tail(p.over, p.over)] : []), typed(p.type)];
    return [first, [typed(1), ...(p.put ? [{ source: p.put[0], edit: typed(p.put[1]) }] : [])]];
  }), { startsAt: PLANS.flatMap((p) => { const from = Date.parse(`${p.at}:00.000Z`); return [from, from + p.minutes * 60_000].map((t) => new Date(t).toISOString()); }) });
  const suggested = built.hashes[15]!, restored = built.hashes[19]!;
  const fixture: ReplayFixture = { workId: V4_DOCUMENT_ID, total: 0, sessions: PLANS.map(() => 2), record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    suggestions: { [suggested]: { kind: "accepted_suggestion", suggestionId: "11111111-2222-4333-8444-555555555555", authorRole: "teacher", beforeRevision: 5,
      anchor: { nodeId: "22222222-2222-4222-8222-222222222222", quote: "izmisljena1", prefix: "", suffix: "", startHint: 0, endHint: 11 } } },
    restores: { [restored]: { kind: "restore", revision: 20, restoredFromRevision: 2 } },
  } };
  return { fixture, plans: PLANS };
}
