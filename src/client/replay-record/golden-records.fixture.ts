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
export type GoldenId = "honest" | "dictated" | "team" | "technical" | "offline";

export type GoldenRecord = {
  id: GoldenId;
  record: ReplayRecord;
  /** The sessions as the server lists them, by the minute it took the segments. */
  sessions: ReplaySession[];
  headHash: string;
  /** The text of each paragraph of the finished work. */
  paragraphs: readonly string[];
};

type Plan = {
  id: GoldenId;
  headHash: string;
  paragraphs: readonly string[];
  /** One entry per segment; `received` is the server's minute when it is not the device's. */
  segments: readonly (V4Writing & { received?: string; events: V4RecordedEdit[] })[];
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
];

export const GOLDEN_IDS: readonly GoldenId[] = PLANS.map((plan) => plan.id);

export async function goldenRecord(id: GoldenId): Promise<GoldenRecord> {
  const { segments, headHash, paragraphs } = PLANS.find((plan) => plan.id === id)!;
  const built = await buildRecordV4(segments.map((segment) => segment.events), { writing: segments, documentId: `ogledni-zapis-${id}` });
  const sessions: ReplaySession[] = [];
  segments.forEach(({ sessionId, at, received = at }, index) => {
    const last = sessions.at(-1);
    if (last !== undefined && segments[index - 1]!.sessionId === sessionId) sessions[sessions.length - 1] = { ...last, lastIndex: index, endedAt: received };
    else sessions.push({ number: sessions.length + 1, firstIndex: index, lastIndex: index, startedAt: received, endedAt: received });
  });
  return { id, headHash, paragraphs, sessions, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
}
