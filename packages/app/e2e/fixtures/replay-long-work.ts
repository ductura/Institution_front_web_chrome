// An invented work long enough to look like a real one: 12 sessions, about 100 changes, 6 chapters. No real text or person.
import { buildRecordV4, type V4RecordedEdit, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import { filler } from "./long-work";
import { goldenSummary, type ReplayFixture } from "./replay-annotations";

type State = Parameters<V4Edit>[0];
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const place = (state: State, n: number) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.attrs.nodeId === id(n)) at = pos; return at < 0; });
  return { at, node: state.doc.nodeAt(at)! };
};
const block = (type: "heading" | "paragraph", n: number, text: string): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create({ nodeId: id(n), ...(type === "heading" && { level: 1 }) }, v4Schema.text(text)));
const more = (n: number, words: number, seed: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.insertText(" " + filler(words, seed), at + node.nodeSize - 1); };
const cut = (n: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.delete(at + 1 + Math.floor(node.content.size * 0.8), at + node.nodeSize - 1); };
const paste = (edit: V4Edit): V4RecordedEdit => ({ source: "paste", edit });

const HEADINGS = ["Uvod", "Teorijski okvir", "Metodologija", "Rezultati", "Rasprava", "Zaključak"];
/** The day of the month (December 2026) of each session. */
const DAYS = [1, 2, 4, 5, 7, 9, 11, 12, 14, 16, 18, 20];

export async function longWorkReplay(edits = 6): Promise<ReplayFixture> {
  const plans: V4RecordedEdit[][] = DAYS.map((_, session) => {
    const events: V4RecordedEdit[] = [];
    // A new chapter in every other session; its two paragraphs are then written and revised.
    const chapter = Math.min(HEADINGS.length - 1, Math.floor(session / 2));
    const [head, first, second] = [chapter * 10 + 10, chapter * 10 + 11, chapter * 10 + 12];
    if (session % 2 === 0) events.push(block("heading", head, HEADINGS[chapter]!), block("paragraph", first, filler(30, first)));
    else events.push(block("paragraph", second, filler(25, second)));
    const target = session % 2 === 0 ? first : second;
    for (let i = 0; i < edits; i++) {
      const typed = more(target, 8 + ((session + i) % 9), session * 10 + i);
      events.push(edits > 6 && i % 2 ? paste(typed) : typed);
    }
    if (session % 3 === 1) events.push(paste(more(target, 34, session)));
    if (session % 2 === 1) events.push(cut(first), more(first, 12, session + 3));
    return events;
  });
  const startsAt = DAYS.map((day, i) => new Date(Date.UTC(2026, 11, day, 9 + (i % 5), 20)).toISOString());
  const built = await buildRecordV4(plans, { startsAt });
  const total = plans.reduce((sum, events) => sum + events.length, 0);
  // The server's own projection: a session is one segment here, and its indexes count segments.
  const sessions = built.segments.map((text, i) => {
    const seen = JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string };
    const session = { number: i + 1, firstIndex: i, lastIndex: i, startedAt: seen.observedStartedAt, endedAt: seen.observedEndedAt };
    return session;
  });
  const summary = goldenSummary("honest");
  return { workId: V4_DOCUMENT_ID, total, projection: { sessions, summary: { ...summary,
    sessions: { ...summary.sessions, count: sessions.length, items: sessions.map((s) => ({ from: s.startedAt, to: s.endedAt })) } } },
    record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
}
