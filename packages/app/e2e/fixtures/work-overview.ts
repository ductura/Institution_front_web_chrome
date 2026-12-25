// A record of eleven sessions over a month: typing, changes, pastes, an import, a transfer from the assistant, an accepted
// suggestion and a restored version. Every word is invented filler; nothing of a real work or person.
import { createHash } from "node:crypto";
import { buildRecordV4, v4Start, V4_DOCUMENT_ID, V4_START_JCS, type V4Edit, type V4RecordedEdit } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import type { Page } from "@playwright/test";
import type { ReplayFixture } from "./replay-annotations";

/** Day, start, minutes, words: typed, put in otherwise (and how), written over, taken out. */
type Plan = { at: string; minutes: number; type: number; put?: ["paste" | "unattributed", number]; over?: number; out?: number;
  /** What the summary says of it besides; with its own paragraph in a long work. */
  event?: "import" | "ai-transfer" | "restore"; paragraph?: true };
const PLANS: readonly Plan[] = [
  { at: "2026-10-19T10:00", minutes: 65, type: 260 },
  { at: "2026-10-21T17:00", minutes: 85, type: 290, over: 20, out: 9 },
  { at: "2026-10-24T09:00", minutes: 40, type: 15, put: ["unattributed", 110], out: 4, event: "import" },
  { at: "2026-11-02T18:00", minutes: 105, type: 260, put: ["paste", 90], over: 30, out: 22 },
  { at: "2026-11-03T18:00", minutes: 60, type: 145, over: 25, out: 12 },
  { at: "2026-11-09T16:00", minutes: 95, type: 220, put: ["unattributed", 90], over: 30, out: 24, event: "ai-transfer" },
  { at: "2026-11-15T12:00", minutes: 50, type: 40, over: 20, out: 18 },
  { at: "2026-11-16T10:00", minutes: 80, type: 170, over: 80, out: 50 },
  { at: "2026-11-22T19:00", minutes: 75, type: 90, put: ["paste", 100], over: 15, out: 15 },
  { at: "2026-11-24T20:00", minutes: 70, type: 60, put: ["unattributed", 30], over: 40, out: 28, event: "restore" },
  { at: "2026-11-26T09:00", minutes: 40, type: 30, over: 12, out: 7 },
];

/**
 * A long invented work: `count` sessions over `days`, with weeks without any, one session of ten hours and one huge paste, and
 * always the same ones. Two in ten hold a paste, an import or a transfer.
 */
export function manyPlans(count: number, days: number): readonly Plan[] {
  let seed = 7;
  const random = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
  const from = Date.parse("2026-10-05T07:00:00.000Z"), day = 86_400_000;
  // Two weeks in the middle stay without work.
  const idle = (d: number) => d >= Math.floor(days * 0.55 / 7) * 7 && d < Math.floor(days * 0.55 / 7) * 7 + 14;
  const free = Array.from({ length: days }, (_, d) => d).filter((d) => !idle(d));
  const perDay = Math.ceil(count / free.length);
  return Array.from({ length: count }, (_, i): Plan => {
    const slot = (i * free.length) / count, d = free[Math.floor(slot)]!;
    const nth = perDay === 1 ? 0 : i - Math.ceil((Math.floor(slot) * count) / free.length);
    const at = new Date(from + d * day + nth * 150 * 60_000 + Math.floor(random() * 20) * 60_000).toISOString().slice(0, 16);
    const type = 20 + Math.floor(random() * 70), kind = random();
    const base = { at, minutes: 15 + Math.floor(random() * 75), type, paragraph: true, over: Math.floor(random() * 9), out: Math.floor(random() * 6) } as const;
    if (i === Math.floor(count * 0.3)) return { ...base, minutes: 600 };
    if (i === Math.floor(count * 0.7)) return { ...base, put: ["paste", 1800] };
    if (i === count - 3) return { ...base, put: ["unattributed", 30], event: "restore" };
    return kind < 0.12 ? { ...base, put: ["paste", 20 + Math.floor(random() * 60)] } : kind < 0.16 ? { ...base, put: ["unattributed", 60], event: "import" }
      : kind < 0.2 ? { ...base, put: ["unattributed", 40], event: "ai-transfer" } : base;
  }).map((p, i, all) => {
    // The ten hours end before the next session begins.
    const after = all[i + 1];
    return after === undefined ? p : { ...p, minutes: Math.min(p.minutes, Math.max(5, (Date.parse(`${after.at}:00.000Z`) - Date.parse(`${p.at}:00.000Z`)) / 60_000 - 45)) };
  });
}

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

const paragraph = (i: number): V4Edit => (state) => state.tr.split(state.doc.content.size - 1, 1, [{ type: state.schema.nodes.paragraph!, attrs: { nodeId: `66666666-6666-4666-8666-${String(i).padStart(12, "0")}` } }]);

const made = new Map<readonly Plan[], Map<string, ReturnType<typeof makeReplay>>>();
/** Made once for each work: a long record takes a while. */
export function overviewReplay(workId = V4_DOCUMENT_ID, plans = PLANS) {
  const works = made.get(plans) ?? new Map<string, ReturnType<typeof makeReplay>>();
  made.set(plans, works);
  const replay = works.get(workId) ?? makeReplay(workId, plans);
  works.set(workId, replay);
  return replay;
}
async function makeReplay(workId: string, plans: readonly Plan[]) {
  next = 0;
  const built = await buildRecordV4(plans.flatMap((p, i): V4RecordedEdit[][] => {
    // The words taken out are of the session before, so they count as gone and not as never written.
    const first: V4RecordedEdit[] = [...(i > 0 && p.out ? [tail(p.out, 0)] : []), ...(p.over && i > 0 ? [tail(p.over, p.over)] : []), ...(p.paragraph && i > 0 ? [paragraph(i)] : []), typed(p.type)];
    return [first, [typed(1), ...(p.put ? [{ source: p.put[0], edit: typed(p.put[1]) }] : [])]];
  }), { startsAt: plans.flatMap((p) => { const from = Date.parse(`${p.at}:00.000Z`); return [from, from + p.minutes * 60_000].map((t) => new Date(t).toISOString()); }), documentId: workId });
  const suggested = built.hashes[15]!;
  const fixture: ReplayFixture = { workId, total: 0,
    // One opening of the work over the whole month: the columns go by the sessions of the summary, not by the replay's.
    sessions: [plans.length * 2], record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    suggestions: { [suggested]: { kind: "accepted_suggestion", suggestionId: "11111111-2222-4333-8444-555555555555", authorRole: "teacher", beforeRevision: 5,
      anchor: { nodeId: "22222222-2222-4222-8222-222222222222", quote: "izmisljena1", prefix: "", suffix: "", startHint: 0, endHint: 11 } } },
    restores: Object.fromEntries(plans.flatMap((p, i) => (p.event === "restore" ? [[built.hashes[2 * i + 1]!, { kind: "restore" as const, revision: 2 * i + 2, restoredFromRevision: 2 }]] : []))),
  } };
  return { fixture, plans };
}

/** The summary and its details as the server makes them from that record: two segments a session, the sessions from their minutes. */
export async function overviewSummary(of = PLANS) {
  const { fixture, plans } = await overviewReplay(V4_DOCUMENT_ID, of);
  const minutes = fixture.record.segments.map((text) => JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string });
  const spans = plans.map((_, i) => ({ from: minutes[2 * i]!.observedStartedAt, to: minutes[2 * i + 1]!.observedEndedAt }));
  const put = (i: number) => ({ from: spans[i]!.to, to: spans[i]!.to });
  const summary = {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: spans.length, items: spans },
    pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: plans.flatMap((p, i) => (p.put?.[0] === "paste" ? [{ at: put(i), characters: p.put[1] < 1000 ? 900 : 24_000, origin: "not_observed" }] : [])) },
    gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
  };
  return { summary, details: {
    summary, activeEditingMinutes: plans.reduce((n, p) => n + p.minutes, 0),
    keyEvents: plans.flatMap((p, i) => (p.event === undefined || p.event === "restore" ? [] : [{ kind: p.event, at: put(i) }])),
    sessionWords: spans.map((s, i) => ({ ...s, wordsAdded: plans[i]!.type + 1 + (plans[i]!.put?.[1] ?? 0) + (i > 0 ? plans[i]!.over ?? 0 : 0), wordsDeleted: i > 0 ? (plans[i]!.over ?? 0) + (plans[i]!.out ?? 0) : 0 })),
    sessionRestores: spans.map((s, i) => ({ ...s, restored: plans[i]!.event === "restore" })),
  } };
}

/** The record as the replay reads it, for the work that asks. */
export async function serveOverviewReplay(page: Page, plans = PLANS) {
  await page.route("**/api/v1/evidence/replay", async (r) => {
    const { documentId, from } = r.request().postDataJSON() as { documentId: string; from: number };
    const { record } = (await overviewReplay(documentId, plans)).fixture;
    // As much as one page of the server may hold; a mark comes with the page that holds its segment.
    const end = Math.min(from + 256, record.segments.length), segments = record.segments.slice(from, end);
    const here = new Set(segments.map((text) => createHash("sha256").update(text).digest("hex")));
    const own = <T,>(marks: Record<string, T> = {}) => Object.fromEntries(Object.entries(marks).filter(([hash]) => here.has(hash)));
    const at = (i: number) => JSON.parse(record.segments.at(i)!) as { observedStartedAt: string; observedEndedAt: string };
    return r.fulfill({ json: { replayFormat: "ductus-evidence-replay-v1", segmentCount: record.segments.length, head: record.head, from, next: end < record.segments.length ? end : null,
      startDocument: from === 0 ? record.startDocument : null, segments, resumeDocuments: {}, restores: own(record.restores), resolutions: {}, suggestions: own(record.suggestions),
      ...(from === 0 ? { sessions: [{ number: 1, firstIndex: 0, lastIndex: record.segments.length - 1, startedAt: at(0).observedStartedAt, endedAt: at(-1).observedEndedAt }] } : {}) } });
  });
}

type Way = "typed" | "pasted_unknown" | "imported_file" | "assistant_inserted";
/** The chapters of the invented work: the words of each paragraph and, when it was not typed, how it came in. */
/** The one paragraph of the text that the record knows too. */
const RECORDED = v4Start.firstChild!.attrs.nodeId as string;
const CHAPTERS: readonly (readonly [string, readonly (number | readonly [number, Way])[]])[] = [
  ["1. Uvod", [70, 95, 60]], ["2. Teorijski okvir", [110, 95, [90, "pasted_unknown"], 105, 85]],
  ["3. Metodologija", [[60, "imported_file"], [50, "imported_file"], 120, 55]],
  ["4. Rezultati", [140, 115, 130, [90, "assistant_inserted"], 85]], ["5. Rasprava", [120, [100, "pasted_unknown"], 95]], ["6. Zaključak", [90, 70]],
];

/** A long work: `count` chapters under each other. */
export const manyChapters = (count: number): typeof CHAPTERS => Array.from({ length: count }, (_, i) => [`${i + 1}. Ogledno poglavlje`, [40 + ((i * 37) % 90), 60]] as const);

/** The text of the work and the ranges of its record; the list has 14 sources and 12 of them are cited. */
export function overviewText(chapters = CHAPTERS) {
  let n = 0;
  const id = () => `44444444-4444-4444-8444-${String((n += 1)).padStart(12, "0")}`;
  const text = (value: string) => ({ type: "text", text: value, marks: [] });
  const sources = Array.from({ length: 14 }, (_, i) => ({ id: `55555555-5555-4555-8555-${String(i + 1).padStart(12, "0")}`, type: "book",
    authors: [{ kind: "person", family: `Ogledni ${String.fromCharCode(65 + i)}`, given: "Ana" }], year: 2010 + i, title: `Ogledna knjiga ${i + 1}`, place: "Grad", publisher: "Nakladnik" }));
  let cited = 0;
  const segments: { blockId: string; start: number; end: number; kind: Way; segmentRef: null }[] = [];
  const nodes = chapters.flatMap(([title, paragraphs]) => [
    { type: "heading", id: id(), level: 1, children: [text(title)] },
    ...paragraphs.map((entry) => {
      const [words, kind] = typeof entry === "number" ? [entry, "typed" as const] : entry;
      const value = `${filler(words)}.`, blockId = kind === "pasted_unknown" && title.startsWith("2.") ? RECORDED : id();
      segments.push({ blockId, start: 0, end: value.length, kind, segmentRef: null });
      return { type: "paragraph", id: blockId, children: [text(value), ...(cited < 12 ? [{ type: "citation", sourceId: sources[cited++]!.id }] : [])] };
    }),
  ]);
  return { document: { schemaVersion: 3, nodes, sources }, segments };
}
