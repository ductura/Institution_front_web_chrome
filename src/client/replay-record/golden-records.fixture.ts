import type { ReplaySession } from "../replay";
import type { ReplayRecord } from "./replay-player";
import { buildRecordV4, splitAtV4, type V4Edit, type V4RecordedEdit, type V4Writing, V4_START_JCS } from "./replay-record-v4.fixture";

/**
 * R-179: one invented record for each ordinary way a work is written. None of
 * them holds anything to talk about, so they are also the negative controls of
 * whatever the replay points out (R-141, R-167): a rule that marks one of them
 * marks dictation, a team, a technical work or a lost connection.
 *
 * The bytes come from the editor's own recorder. `headHash` pins them: a
 * release that writes or reads the same writing differently fails here.
 */
export type GoldenId = "honest" | "dictated" | "team" | "technical" | "offline" | "built";

/** A version of a drawing kept beside the work, by the segment the server had last when it took the version. */
export type GoldenDrawing = { drawingId: string; versionId: string; title: string; version: number; afterSegmentHash: string | null };

export type GoldenRecord = {
  id: GoldenId;
  record: ReplayRecord;
  /** The sessions as the server lists them, by the minute it took the segments. */
  sessions: ReplaySession[];
  headHash: string;
  /** The text of each paragraph of the finished work. */
  paragraphs: readonly string[];
  /** In the order the server took them; empty for a work without drawings. */
  drawings: readonly GoldenDrawing[];
};

type Plan = {
  id: GoldenId;
  headHash: string;
  paragraphs: readonly string[];
  /** One entry per segment; `received` is the server's minute when it is not the device's. */
  segments: readonly (V4Writing & { received?: string; events: V4RecordedEdit[] })[];
  /** Each version of the one drawing: the number of segments the server had before it. */
  drawnAfter?: readonly number[];
};

const append = (text: string): V4Edit => (state) => state.tr.insertText(text, state.doc.content.size - 1);
/** Typing: one change per word, as a pause between words closes the event. */
const typed = (text: string): V4Edit[] => text.split(/(?<= )/).map(append);
const dictated = (phrase: string): V4RecordedEdit => ({ source: "keyless-input", edit: append(phrase) });
const newParagraph: V4Edit = (state) => splitAtV4(state.doc.content.size - 1)(state);
const takeBack = (characters: number): V4Edit => (state) => {
  const end = state.doc.content.size - 1;
  return state.tr.delete(end - characters, end);
};
/** Put in from a dialog, with no key in the text, so the editor observes no source (`sourceOfChange`). */
const fromDialog = (edit: V4Edit): V4RecordedEdit => ({ source: "unattributed", edit });
const formula = (tex: string) => fromDialog((state) => state.tr.insert(state.doc.content.size - 1, state.schema.nodes.inlineFormula!.create({ tex })));
/** The same formula written on in its dialog: its place stays, only the LaTeX is another. */
const rewriteFormula = (tex: string) => fromDialog((state) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.type.name === "inlineFormula") at = pos; });
  return state.tr.setNodeMarkup(at, undefined, { ...state.doc.nodeAt(at)!.attrs, tex });
});
/** One cell of the only table gets another value. */
const writeCell = (row: number, column: number, value: string): V4Edit => (state) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.type.name === "table") at = pos; });
  const { attrs } = state.doc.nodeAt(at)!;
  const rows = (attrs.rows as string[][]).map((cells, r) => cells.map((cell, c) => (r === row && c === column ? value : cell)));
  return state.tr.setNodeMarkup(at, undefined, { ...attrs, rows });
};
/** As the editor's own command: a table at the end of the work gets an empty paragraph after it, in the same change. */
const table = (rows: string[][]) => fromDialog((state) => state.tr.insert(state.doc.content.size, [
  state.schema.nodes.table!.create({ nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1", rows, header: true, stripes: true, landscape: false }),
  state.schema.nodes.paragraph!.create({ nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }),
]));

const PLANS: readonly Plan[] = [
  {
    id: "honest",
    headHash: "884cc8cb8a690db9e42013414f907795ce3c665bdced35b74625b6ed4659e390",
    paragraphs: ["Ogledni uvod u temu.", "Ogledna razrada teme."],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", sessionId: "sesija-1", events: [...typed("Ogledni uvod u temuu"), takeBack(1), append(".")] },
      { at: "2026-12-10T16:00:00.000Z", sessionId: "sesija-2", events: [newParagraph, ...typed("Ogledna razrada teme.")] },
    ],
  },
  {
    id: "dictated",
    headHash: "ab50f11fa8853aaf59f0adc1f85ad95a9adca393ab0402a9006b57485ac8ec72",
    paragraphs: ["Ogledna izgovorena rečenica koja stiže odjednom. Druga ogledna izgovorena rečenica."],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", sessionId: "sesija-1", events: [dictated("Ogledna izgovorena rečenica koja stiže odjednom.")] },
      { at: "2026-12-09T10:05:00.000Z", sessionId: "sesija-1", events: [dictated(" Druga ogledna izgovorena rečenica.")] },
    ],
  },
  {
    // Who wrote which segment is not in the record yet (IP-13); two people show here only as two sessions.
    id: "team",
    headHash: "a10da14150ab63947de73e3f3074f27a9d9abf5e9a8c6d3b3d1bdef5dc14ac0c",
    paragraphs: ["Prvi član piše uvod.", "Drugi član piše razradu. Prvi član dopunjuje."],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", sessionId: "sesija-prvog-1", events: typed("Prvi član piše uvod.") },
      { at: "2026-12-09T10:20:00.000Z", sessionId: "sesija-drugog", events: [newParagraph, ...typed("Drugi član piše razradu.")] },
      { at: "2026-12-09T11:30:00.000Z", sessionId: "sesija-prvog-2", events: typed(" Prvi član dopunjuje.") },
    ],
  },
  {
    id: "technical",
    headHash: "5816ea39326fa41ff2e2281477ebcfa07066b1ddf9b93aeb4cccb0d31a7b215d",
    paragraphs: ["Ogledni zakon glasi , a mjerenja su u tablici.", ""],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", sessionId: "sesija-1", events: [...typed("Ogledni zakon glasi "), formula("F = m a"), ...typed(", a mjerenja su u tablici.")] },
      { at: "2026-12-09T10:10:00.000Z", sessionId: "sesija-1", events: [table([["Masa", "Sila"], ["2", "19,6"], ["4", "39,2"]])] },
    ],
  },
  {
    // Written without a connection: the device's minutes are hours before the server's, and nothing is missing.
    id: "offline",
    headHash: "2ba5f8a8c32f8be62cfada707e7981faddda3ac0dae68e088490ed475405b872",
    paragraphs: ["Ogledni tekst pisan bez mreže. Nastavak bez mreže."],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", received: "2026-12-09T18:30:00.000Z", sessionId: "sesija-1", events: typed("Ogledni tekst pisan bez mreže.") },
      { at: "2026-12-09T12:00:00.000Z", received: "2026-12-09T18:30:00.000Z", sessionId: "sesija-1", events: typed(" Nastavak bez mreže.") },
    ],
  },
  {
    // R-11: a formula built in three steps, a table with one value corrected, and a drawing kept in two versions beside the work.
    id: "built",
    headHash: "0fd120e021496d326a5b8b7d393aebefb2f17536399afdab1a898ae89cd3fda9",
    paragraphs: ["Ogledni zakon glasi ", ""],
    segments: [
      { at: "2026-12-09T10:00:00.000Z", sessionId: "sesija-1", events: [...typed("Ogledni zakon glasi "), formula("F")] },
      { at: "2026-12-09T10:10:00.000Z", sessionId: "sesija-1", events: [rewriteFormula("F = m")] },
      { at: "2026-12-09T10:20:00.000Z", sessionId: "sesija-1", events: [rewriteFormula("F = m a"), table([["Masa", "Sila"], ["2", "19,6"], ["4", "29,2"]])] },
      { at: "2026-12-09T10:30:00.000Z", sessionId: "sesija-1", events: [writeCell(2, 1, "39,2")] },
    ],
    drawnAfter: [1, 3],
  },
];

export const GOLDEN_IDS: readonly GoldenId[] = PLANS.map((plan) => plan.id);

export async function goldenRecord(id: GoldenId): Promise<GoldenRecord> {
  const { segments, headHash, paragraphs, drawnAfter = [] } = PLANS.find((plan) => plan.id === id)!;
  const built = await buildRecordV4(segments.map((segment) => segment.events), { writing: segments, documentId: `ogledni-zapis-${id}` });
  const sessions: ReplaySession[] = [];
  segments.forEach(({ sessionId, at, received = at }, index) => {
    const last = sessions.at(-1);
    if (last !== undefined && segments[index - 1]!.sessionId === sessionId) sessions[sessions.length - 1] = { ...last, lastIndex: index, endedAt: received };
    else sessions.push({ number: sessions.length + 1, firstIndex: index, lastIndex: index, startedAt: received, endedAt: received });
  });
  const drawings = drawnAfter.map((count, index): GoldenDrawing => ({
    drawingId: "dddddddd-dddd-4ddd-8ddd-dddddddddd00", versionId: `dddddddd-dddd-4ddd-8ddd-dddddddddd0${index + 1}`,
    title: "Ogledni nacrt", version: index + 1, afterSegmentHash: built.hashes[count - 1] ?? null,
  }));
  return { id, headHash, paragraphs, sessions, drawings, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
}
