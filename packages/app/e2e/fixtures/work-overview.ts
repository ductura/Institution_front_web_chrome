// A record of eleven sessions over a month: typing, changes, pastes, an import, a transfer from the assistant, an accepted
// suggestion and a restored version. Every word is invented filler; nothing of a real work or person.
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit, type V4RecordedEdit } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import type { Page } from "@playwright/test";
import type { ReplayFixture } from "./replay-annotations";

/** Day, start, minutes, words: typed, put in otherwise (and how), written over, taken out. */
type Plan = { at: string; minutes: number; type: number; put?: ["paste" | "unattributed", number]; over?: number; out?: number };
const PLANS: readonly Plan[] = [
  { at: "2026-10-19T10:00", minutes: 65, type: 260 },
  { at: "2026-10-21T17:00", minutes: 85, type: 290, over: 20, out: 9 },
  { at: "2026-10-24T09:00", minutes: 40, type: 15, put: ["unattributed", 110], out: 4 },
  { at: "2026-11-02T18:00", minutes: 105, type: 260, put: ["paste", 90], over: 30, out: 22 },
  { at: "2026-11-03T18:00", minutes: 60, type: 145, over: 25, out: 12 },
  { at: "2026-11-09T16:00", minutes: 95, type: 220, put: ["unattributed", 90], over: 30, out: 24 },
  { at: "2026-11-15T12:00", minutes: 50, type: 40, over: 20, out: 18 },
  { at: "2026-11-16T10:00", minutes: 80, type: 170, over: 80, out: 50 },
  { at: "2026-11-22T19:00", minutes: 75, type: 90, put: ["paste", 100], over: 15, out: 15 },
  { at: "2026-11-24T20:00", minutes: 70, type: 60, put: ["unattributed", 30], over: 40, out: 28 },
  { at: "2026-11-26T09:00", minutes: 40, type: 30, over: 12, out: 7 },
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

export async function overviewReplay(workId = V4_DOCUMENT_ID) {
  next = 0;
  const built = await buildRecordV4(PLANS.flatMap((p, i): V4RecordedEdit[][] => {
    // The words taken out are of the session before, so they count as gone and not as never written.
    const first: V4RecordedEdit[] = [...(i > 0 && p.out ? [tail(p.out, 0)] : []), ...(p.over && i > 0 ? [tail(p.over, p.over)] : []), typed(p.type)];
    return [first, [typed(1), ...(p.put ? [{ source: p.put[0], edit: typed(p.put[1]) }] : [])]];
  }), { startsAt: PLANS.flatMap((p) => { const from = Date.parse(`${p.at}:00.000Z`); return [from, from + p.minutes * 60_000].map((t) => new Date(t).toISOString()); }), documentId: workId });
  const suggested = built.hashes[15]!, restored = built.hashes[19]!;
  const fixture: ReplayFixture = { workId, total: 0,
    // One opening of the work over the whole month: the columns go by the sessions of the summary, not by the replay's.
    sessions: [PLANS.length * 2], record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    suggestions: { [suggested]: { kind: "accepted_suggestion", suggestionId: "11111111-2222-4333-8444-555555555555", authorRole: "teacher", beforeRevision: 5,
      anchor: { nodeId: "22222222-2222-4222-8222-222222222222", quote: "izmisljena1", prefix: "", suffix: "", startHint: 0, endHint: 11 } } },
    restores: { [restored]: { kind: "restore", revision: 20, restoredFromRevision: 2 } },
  } };
  return { fixture, plans: PLANS };
}

/** The summary and its details as the server makes them from that record: two segments a session, the sessions from their minutes. */
export async function overviewSummary() {
  const { fixture, plans } = await overviewReplay();
  const minutes = fixture.record.segments.map((text) => JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string });
  const spans = plans.map((_, i) => ({ from: minutes[2 * i]!.observedStartedAt, to: minutes[2 * i + 1]!.observedEndedAt }));
  const put = (i: number) => ({ from: spans[i]!.to, to: spans[i]!.to });
  const summary = {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: spans.length, items: spans },
    pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [3, 8].map((i) => ({ at: put(i), characters: 900, origin: "not_observed" })) },
    gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
  };
  return { summary, details: {
    summary, activeEditingMinutes: plans.reduce((n, p) => n + p.minutes, 0),
    keyEvents: [{ kind: "import", at: put(2) }, { kind: "ai-transfer", at: put(5) }],
    sessionWords: spans.map((s, i) => ({ ...s, wordsAdded: plans[i]!.type + 1 + (plans[i]!.put?.[1] ?? 0) + (i > 0 ? plans[i]!.over ?? 0 : 0), wordsDeleted: i > 0 ? (plans[i]!.over ?? 0) + (plans[i]!.out ?? 0) : 0 })),
    sessionRestores: spans.map((s, i) => ({ ...s, restored: i === 9 })),
  } };
}

/** The whole record on one page of the replay, for the work that asks. */
export async function serveOverviewReplay(page: Page) {
  await page.route("**/api/v1/evidence/replay", async (r) => {
    const { documentId } = r.request().postDataJSON() as { documentId: string };
    const { record } = (await overviewReplay(documentId)).fixture;
    const last = record.segments.length - 1;
    return r.fulfill({ json: { replayFormat: "ductus-evidence-replay-v1", segmentCount: record.segments.length, head: record.head, from: 0, next: null, startDocument: record.startDocument,
      segments: record.segments, resumeDocuments: {}, restores: record.restores, resolutions: {}, suggestions: record.suggestions,
      sessions: [{ number: 1, firstIndex: 0, lastIndex: last, startedAt: "2026-10-19T10:00:00.000Z", endedAt: "2026-11-26T09:40:00.000Z" }] } });
  });
}

type Way = "typed" | "pasted_unknown" | "imported_file" | "assistant_inserted";
/** The chapters of the invented work: the words of each paragraph and, when it was not typed, how it came in. */
const CHAPTERS: readonly (readonly [string, readonly (number | readonly [number, Way])[]])[] = [
  ["1. Uvod", [70, 95, 60]], ["2. Teorijski okvir", [110, 95, [90, "pasted_unknown"], 105, 85]],
  ["3. Metodologija", [[60, "imported_file"], [50, "imported_file"], 120, 55]],
  ["4. Rezultati", [140, 115, 130, [90, "assistant_inserted"], 85]], ["5. Rasprava", [120, [100, "pasted_unknown"], 95]], ["6. Zaključak", [90, 70]],
];

/** The text of the work and the ranges of its record; the list has 14 sources and 12 of them are cited. */
export function overviewText() {
  let n = 0;
  const id = () => `44444444-4444-4444-8444-${String((n += 1)).padStart(12, "0")}`;
  const text = (value: string) => ({ type: "text", text: value, marks: [] });
  const sources = Array.from({ length: 14 }, (_, i) => ({ id: `55555555-5555-4555-8555-${String(i + 1).padStart(12, "0")}`, type: "book",
    authors: [{ kind: "person", family: `Ogledni ${String.fromCharCode(65 + i)}`, given: "Ana" }], year: 2010 + i, title: `Ogledna knjiga ${i + 1}`, place: "Grad", publisher: "Nakladnik" }));
  let cited = 0;
  const segments: { blockId: string; start: number; end: number; kind: Way; segmentRef: null }[] = [];
  const nodes = CHAPTERS.flatMap(([title, paragraphs]) => [
    { type: "heading", id: id(), level: 1, children: [text(title)] },
    ...paragraphs.map((entry) => {
      const [words, kind] = typeof entry === "number" ? [entry, "typed" as const] : entry;
      const value = `${filler(words)}.`, blockId = id();
      segments.push({ blockId, start: 0, end: value.length, kind, segmentRef: null });
      return { type: "paragraph", id: blockId, children: [text(value), ...(cited < 12 ? [{ type: "citation", sourceId: sources[cited++]!.id }] : [])] };
    }),
  ]);
  return { document: { schemaVersion: 3, nodes, sources }, segments };
}
