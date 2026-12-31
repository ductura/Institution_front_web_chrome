import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Transform } from "@tiptap/pm/transform";

import type { ProcessSummaryV1 } from "../../../../src/client/process-summary";
import type { ReplaySession } from "../../../../src/client/replay";
import type { GoldenId } from "../../../../src/client/replay-record/golden-records.fixture";
import type { ReplayRecord } from "../../../../src/client/replay-record/replay-player";
import { buildRecordV4, splitAtV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Start } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import { buildRecord, jcsOf, RECORD_DOCUMENT_ID, startNode } from "../../../../src/client/replay-record/replay-record.fixture";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { expect, type Page } from "./test";

export type ReplayRole = "student" | "teacher";
export type ReplayMode = "valid" | "tampered" | "foreign" | "restart" | "denied";
export const ASSIGNMENT_ID = "00000000-0000-4000-8000-0000000000a1";
const COURSE_ID = "00000000-0000-4000-8000-0000000000c1";
const TITLE = "Ogledni rad za reprodukciju";
const COURSE = "Ogledni kolegij";
const DUE = "2099-12-15T22:59:00.000Z";
export const OWN_TEXT = "Ogledni početak.";
export const FIRST_PART = " Prvi dio prijedloga.";
export const SECOND_PART = " Drugi dio prijedloga.";
export const PASTE_TEXT = " Ogledna zalijepljena rečenica.".repeat(12);
export const PASTE_THRESHOLD = 200;

type Vector = { route: string; name: string; response: { body: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const vector = (route: string, name: string) => {
  const found = vectors.find(v => v.route === route && v.name === name);
  if (!found) throw new Error("Missing contract vector: " + route + "/" + name);
  return found.response.body;
};
const baseProfile = vector("profile.me.get", "teacher-without-name");
export const SESSION_TAG = baseProfile.sessionTag;
if (typeof SESSION_TAG !== "string") throw new Error("Missing session tag in contract fixture");

export type ReplayFixture = {
  workId: string;
  record: ReplayRecord;
  total: number;
  /** The segments of each session; one each when not given. */
  sessions?: readonly number[];
  /** A known projection takes precedence over the annotation examples inferred from the step count. */
  projection?: { sessions: ReplaySession[]; summary: ProcessSummaryV1 };
};

// The server groups observed segment minutes across pauses of at most 30 minutes for the
// summary. Replay sessions instead use receipt minutes. The offline segments arrive together.
export function goldenSummary(id: GoldenId): ProcessSummaryV1 {
  const span = (start: string, end = start, day = "09") => ({
    from: `2026-12-${day}T${start}:00.000Z`, to: `2026-12-${day}T${end}:00.000Z`,
  });
  const items = {
    honest: [span("10:00"), span("16:00", "16:00", "10")],
    dictated: [span("10:00", "10:05")],
    team: [span("10:00", "10:20"), span("11:30")],
    technical: [span("10:00", "10:10")],
    offline: [span("10:00"), span("12:00")],
  }[id];
  return {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: items.length, items },
    pastes: { evidenceKind: "observed", listedAboveCharacters: PASTE_THRESHOLD, smallerCount: 0, listed: [] },
    gaps: { evidenceKind: "observed", items: [] },
    recordState: "complete",
  };
}

const append = (text: string): V4Edit => state => state.tr.insertText(text, state.doc.content.size - 1);

/** Source is chosen before recording; canonical bytes and hashes are never rewritten. */
export async function annotatedReplay(): Promise<ReplayFixture> {
  const built = await buildRecordV4([
    [append(OWN_TEXT)],
    [append(FIRST_PART), { source: "unattributed", edit: append(SECOND_PART) }],
    [append(" Završni vlastiti unos."), { source: "paste", edit: append(PASTE_TEXT) }],
  ]);
  const hash = built.hashes[1]!;
  return { workId: V4_DOCUMENT_ID, total: 5, record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    restores: { [hash]: { kind: "restore", revision: 6, restoredFromRevision: 2 } },
    suggestions: { [hash]: { kind: "accepted_suggestion", suggestionId: "11111111-2222-4333-8444-555555555555",
      authorRole: "teacher", beforeRevision: 5, anchor: { nodeId: String(v4Start.firstChild!.attrs.nodeId),
        quote: OWN_TEXT, prefix: "", suffix: "", startHint: 0, endHint: OWN_TEXT.length } } },
    resolutions: { [hash]: { kind: "keep_local", conflictBaseRevision: 4 } },
  } };
}

/** The third change opens a segment whose client said that steps before it were not received; the chain itself is whole. */
export async function notReceivedReplay(): Promise<ReplayFixture> {
  const built = await buildRecordV4([
    [append("Gradska knjižnica produljila je radno vrijeme u jesenskom semestru."), append(" Najviše posjeta bilježi se u večernjim satima.")],
    [{ source: "unattributed", edit: append(" Anketa među čitateljima pokazuje da studenti najčešće traže mirno mjesto za rad. Zato su u prizemlju uređena dva nova radna prostora.") }],
    [append(" U nastavku se uspoređuju dva semestra.")],
  ]);
  return { workId: V4_DOCUMENT_ID, total: 4, record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" } },
  } };
}

/** R-169: the first segment was written on a clock five hours behind UTC, the last on the clock of Zagreb; the middle one states none. */
export async function otherZoneReplay(): Promise<ReplayFixture> {
  const fixture = await notReceivedReplay();
  const { segments, startDocument, head, resumeDocuments } = fixture.record;
  const hashes = await Promise.all(segments.map(text => sha256WebCrypto(text)));
  const received = (text: string) => new Date(Date.parse((JSON.parse(text) as { observedEndedAt: string }).observedEndedAt) + 60_000).toISOString();
  return { ...fixture, record: { startDocument, segments, head, resumeDocuments,
    arrivals: Object.fromEntries(segments.map((text, i) => [hashes[i]!, { receivedAt: received(text), late: false }])),
    deviceOffsets: { [hashes[0]!]: { statedBy: "client", utcOffsetMinutes: -300 }, [hashes[2]!]: { statedBy: "client", utcOffsetMinutes: 60 } },
  } };
}

/** An invented source and the record of a work that cites it in both paragraphs, then types after the second citation. */
export const CITED_SOURCE = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", type: "book", title: "Ogledni izvor", year: 2021,
  authors: [{ kind: "person", family: "Ogledić", given: "Ana" }], place: "Zagreb", publisher: "Ogledni nakladnik",
} as const;
const cite = (locator: string): V4Edit => state => state.tr.setDocAttribute("sources", [CITED_SOURCE])
  .insert(state.doc.content.size - 1, [state.schema.text(" "), state.schema.nodes.citation!.create({ sourceId: CITED_SOURCE.id, locator })]);
export async function citedReplay(): Promise<ReplayFixture> {
  const built = await buildRecordV4([
    [append(OWN_TEXT), cite("7")],
    [state => splitAtV4(state.doc.content.size - 1)(state), append("Drugi ogledni odlomak."), cite("12")],
    [append(" Završni vlastiti unos.")],
  ]);
  return { workId: V4_DOCUMENT_ID, total: 8, record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
  } };
}

/** An actual initial gap and resume checkpoint, each sharing a position with a real paste. */
export function interruptedReplay(followup?: string): ReplayFixture {
  const resumed = new Transform(startNode).insert(1, startNode.type.schema.text("OBNOVLJENO ")).doc;
  const built = buildRecord(startNode, [
    { at: "10:00", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("PRVO ")); } }] },
    { at: "10:02", from: resumed, events: [
      { source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("NASTAVAK ")); } },
      ...(followup ? [{ edit: (tr: Transform) => { tr.insert(1, tr.doc.type.schema.text(followup)); } }] : []),
    ] },
  ]);
  const hash = (JSON.parse(built.segments[1]!) as { initialDocumentHash: string }).initialDocumentHash;
  return { workId: RECORD_DOCUMENT_ID, total: followup ? 3 : 2,
    record: { startDocument: jcsOf(startNode), segments: built.segments, head: built.head, resumeDocuments: { [hash]: jcsOf(resumed) } } };
}

export async function serveReplay(page: Page, role: ReplayRole, fixture: ReplayFixture, mode: ReplayMode = "valid", /** The submitted revisions, in order. */ submitted: readonly number[] = [], comments: readonly object[] = []) {
  const { workId, record } = fixture;
  const seen = { pages: [] as number[], summaries: 0 };
  let restarted = false;
  const profile = { ...baseProfile, roles: [role], displayName: role === "teacher" ? "Ogledni nastavnik" : "Ogledni student" };
  await page.route("**/api/v1/me", r => r.fulfill({ json: profile }));
  await page.route("**/api/v1/student/assignments", r => r.fulfill({ json: {
    courses: [{ id: COURSE_ID, name: COURSE, assignments: [{ id: ASSIGNMENT_ID, title: TITLE, dueAt: DUE, noticeFirst: false }] }],
  } }));
  await page.route("**/api/v1/student/assignment-work", r => r.fulfill({ json: { assignments: [{ assignmentId: ASSIGNMENT_ID, workState: "in_progress" }] } }));
  await page.route("**/api/v1/student/works", r => mode === "denied"
    ? r.fulfill({ status: 403, json: { error: "forbidden" } })
    : r.fulfill({ json: { works: [{
      workId, assignmentId: ASSIGNMENT_ID, assignmentTitle: TITLE, courseId: COURSE_ID, courseName: COURSE,
      academicYear: "2026/2027", dueAt: DUE, state: "in_progress", revision: 8, submittedAt: null, language: "hr",
    }] } }));
  await page.route("**/api/v1/teacher/access", r => mode === "denied"
    ? r.fulfill({ status: 403, json: { error: "forbidden" } })
    : r.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + workId, r => r.fulfill({ json: {
    ...vector("teacher.work.get", "middle-work"), documentId: workId, assignmentId: ASSIGNMENT_ID,
    studentName: "Ogledni student", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route("**/api/v1/teacher/courses", r => r.fulfill({ json: { courses: [{
    id: COURSE_ID, name: COURSE, academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: ASSIGNMENT_ID, title: TITLE, workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z",
      dueAt: DUE, currentVersion: 1, enrolledStudents: 1 }],
  }] } }));
  const spans = record.segments.map(text => JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string });
  let firstIndex = 0;
  const sessions = fixture.projection?.sessions ?? (fixture.sessions ?? spans.map(() => 1)).map((size, i) => {
    const session = { number: i + 1, firstIndex, lastIndex: firstIndex + size - 1, startedAt: spans[firstIndex]!.observedStartedAt, endedAt: spans[firstIndex + size - 1]!.observedEndedAt };
    firstIndex += size;
    return session;
  });
  // The history of submissions, by the ids and the times of this record.
  const events = submitted.map((revision, i) => {
    const id = `00000000-0000-4000-8000-0000000000b${i + 1}`;
    return { kind: "submission", id, attempt: i + 1, submissionId: id, revision, at: sessions.find(s => s.firstIndex < revision && s.lastIndex >= revision - 1)!.endedAt, afterDeadline: false, receipt: null };
  });
  await page.route("**/api/v1/student/assignments/" + ASSIGNMENT_ID + "/submission/history", r => r.fulfill({ json: { withdrawalAllowed: true, dueAt: DUE, events } }));
  await page.route("**/api/v1/teacher/assignments/" + ASSIGNMENT_ID + "/students/*/submission-history", r => r.fulfill({ json: { events } }));
  await page.route("**/api/v1/process-summary", r => {
    seen.summaries++;
    expect(r.request().postDataJSON()).toEqual({ documentId: workId });
    if (fixture.projection) return r.fulfill({ json: fixture.projection.summary });
    const first = sessions[0]!, last = sessions.at(-1)!;
    const hasGap = fixture.total === 2 || Object.keys(record.resumeDocuments).length > 0;
    return r.fulfill({ json: {
      summaryFormat: "ductus-process-summary-v1",
      sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: sessions.length ? 1 : 0, items: sessions.length ? [{ from: first.startedAt, to: last.endedAt }] : [] },
      pastes: { evidenceKind: "observed", listedAboveCharacters: PASTE_THRESHOLD, smallerCount: 0,
        listed: fixture.total === 5 ? [{ at: { from: last.startedAt, to: last.endedAt }, characters: PASTE_TEXT.length, origin: "not_observed" }] : [] },
      gaps: { evidenceKind: "observed", items: hasGap ? [{ previousEndedAt: first.endedAt, nextStartedAt: last.startedAt }] : [] },
      recordState: hasGap ? "has_gaps" : "complete",
    } });
  });
  const hashes = await Promise.all(record.segments.map(text => sha256WebCrypto(text)));
  await page.route("**/api/v1/comments/list", r => r.fulfill({ json: { comments } }));
  const explanations: Record<string, unknown>[] = [];
  await page.route("**/api/v1/works/" + workId + "/event-explanations", r => {
    if (r.request().method() === "GET") return r.fulfill({ json: { explanations } });
    const added = { explanationId: `00000000-0000-4000-8000-0000000000e${explanations.length}`, createdAt: "2026-10-20T09:00:00.000Z" };
    explanations.push({ text: null, supersedes: null, ...(r.request().postDataJSON() as object), ...added });
    return r.fulfill({ status: 201, json: added });
  });
  await page.route("**/api/v1/evidence/replay", r => {
    const body = r.request().postDataJSON() as { documentId: string; from: number; head?: unknown };
    expect(body.documentId).toBe(workId);
    if (body.from !== 0) expect(body.head).toEqual(record.head);
    seen.pages.push(body.from);
    if (mode === "restart" && body.from === 2 && !restarted) {
      restarted = true;
      return r.fulfill({ status: 409, json: { status: "record_changed" } });
    }
    const end = Math.min(body.from + 2, record.segments.length);
    const segments = record.segments.slice(body.from, end);
    if (mode === "tampered" && body.from === 0) segments[0] += " ";
    // As the server does it, a mark comes with the page that holds its segment.
    const own = <T,>(marks: Record<string, T> = {}) => Object.fromEntries(Object.entries(restarted ? {} : marks).filter(([hash]) => hashes.slice(body.from, end).includes(hash)));
    return r.fulfill({ json: {
      replayFormat: "ductus-evidence-replay-v1", segmentCount: record.segments.length, head: record.head,
      from: body.from, next: end < record.segments.length ? end : null, startDocument: body.from === 0 ? record.startDocument : null,
      segments, resumeDocuments: body.from === 0 ? record.resumeDocuments : {},
      ...(body.from === 0 ? { sessions } : {}),
      restores: own(record.restores), resolutions: own(record.resolutions),
      ...(record.arrivals ? { arrivals: own(record.arrivals) } : {}),
      ...(record.deviceOffsets ? { deviceOffsets: own(record.deviceOffsets) } : {}),
      ...(record.stepsNotReceived ? { stepsNotReceived: own(record.stepsNotReceived) } : {}),
      suggestions: body.from === 0 && mode === "foreign" ? { [record.head!.segmentHash]: Object.values(record.suggestions!)[0] } : own(record.suggestions),
    } });
  });
  const path = "/aplikacija/" + (role === "student" ? "student/radni-prostor/" + ASSIGNMENT_ID : "nastavnik/rad/" + workId) + "/reprodukcija";
  return { seen, path, sessions };
}

/** The student's own submitted version of the record: its receipt names the record's head and last document. */
export async function serveSubmittedReplay(page: Page, fixture: ReplayFixture, revision = 8) {
  const { path } = await serveReplay(page, "student", fixture);
  const last = JSON.parse(fixture.record.segments.at(-1)!) as { finalDocumentHash: string };
  const signed = structuredClone(vectors.find(v => v.route === "teacher.submission-receipt.get" && v.response.body.state === "potvrdeno")!.response.body) as
    { receipt: { payload: Record<string, unknown>; payloadDigestSha256: string } };
  Object.assign(signed.receipt.payload, { documentId: fixture.workId, assignmentId: ASSIGNMENT_ID, revision,
    evidenceHeadSegmentHash: fixture.record.head!.segmentHash, artifactSha256: last.finalDocumentHash });
  signed.receipt.payloadDigestSha256 = createHash("sha256").update(canonicalizeJcs(signed.receipt.payload)).digest("hex");
  await page.route("**/api/v1/student/assignment-work", r => r.fulfill({ json: { assignments: [{ assignmentId: ASSIGNMENT_ID, workState: "submitted" }] } }));
  await page.route("**/api/v1/student/assignments/" + ASSIGNMENT_ID + "/submission", r => r.fulfill({ json: signed }));
  return { path: `${path}?predano=${revision}` };
}
