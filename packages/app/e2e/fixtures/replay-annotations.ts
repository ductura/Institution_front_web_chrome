import { readFileSync } from "node:fs";
import { Transform } from "@tiptap/pm/transform";

import type { ReplayRecord } from "../../../../src/client/replay-record/replay-player";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Start } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_JCS } from "../../../editor-core/src/document/document/revision-zero";
import { buildRecord, jcsOf, RECORD_DOCUMENT_ID, serverReplayer, startNode } from "../../../../src/client/replay-record/replay-record.fixture";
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

export type ReplayFixture = { workId: string; record: ReplayRecord; total: number };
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

/** An actual initial gap and resume checkpoint, each sharing a position with a real paste. */
export function interruptedReplay(): ReplayFixture {
  const resumed = new Transform(startNode).insert(1, startNode.type.schema.text("OBNOVLJENO ")).doc;
  const built = buildRecord(startNode, [
    { at: "10:00", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("PRVO ")); } }] },
    { at: "10:02", from: resumed, events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("NASTAVAK ")); } }] },
  ]);
  const hash = (JSON.parse(built.segments[1]!) as { initialDocumentHash: string }).initialDocumentHash;
  return { workId: RECORD_DOCUMENT_ID, total: 2,
    record: { startDocument: jcsOf(startNode), segments: built.segments, head: built.head, resumeDocuments: { [hash]: jcsOf(resumed) } } };
}

/** A record that begins later than the work (its first segment does not start from revision zero), with a break, a version submitted after it and one more change. */
export function startsLaterAfterSubmit(): ReplayFixture {
  const resumed = new Transform(startNode).insert(1, startNode.type.schema.text("OBNOVLJENO ")).doc;
  const built = buildRecord(startNode, [
    { at: "10:00", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("PRVO ")); } }] },
    { at: "10:02", from: resumed, events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("NASTAVAK ")); } }] },
    { at: "10:04", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("KRAJ ")); } }] },
  ]);
  const hash = (JSON.parse(built.segments[1]!) as { initialDocumentHash: string }).initialDocumentHash;
  return { workId: RECORD_DOCUMENT_ID, total: 3,
    record: { startDocument: jcsOf(startNode), segments: built.segments, head: built.head, resumeDocuments: { [hash]: jcsOf(resumed) } } };
}

/**
 * A record from the start of the work (revision zero), a break and a resume checkpoint, a version submitted after the resumed
 * segment, and one more change: the left page of the comparison is the verified restored text of that version.
 */
export function interruptedAfterSubmit(): ReplayFixture {
  const zero = serverReplayer.load(JSON.parse(REVISION_ZERO_JCS));
  const resumed = new Transform(zero).insert(1, zero.type.schema.text("OBNOVLJENO ")).doc;
  const built = buildRecord(zero, [
    { at: "10:00", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("PRVO ")); } }] },
    { at: "10:02", from: resumed, events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("NASTAVAK ")); } }] },
    { at: "10:04", events: [{ source: "paste", edit: tr => { tr.insert(1, tr.doc.type.schema.text("KRAJ ")); } }] },
  ]);
  const hash = (JSON.parse(built.segments[1]!) as { initialDocumentHash: string }).initialDocumentHash;
  return { workId: RECORD_DOCUMENT_ID, total: 3,
    record: { startDocument: jcsOf(zero), segments: built.segments, head: built.head, resumeDocuments: { [hash]: jcsOf(resumed) } } };
}
export async function serveReplay(page: Page, role: ReplayRole, fixture: ReplayFixture, mode: ReplayMode = "valid", /** The submitted revisions, in order. */ submitted: readonly number[] = []) {
  const { workId, record } = fixture;
  const seen = { pages: [] as number[], summaries: 0 };
  let restarted = false;
  const profile = { ...baseProfile, roles: [role], displayName: "Ogledni student" };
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
  const sessions = record.segments.map((text, i) => {
    const segment = JSON.parse(text) as { observedStartedAt: string; observedEndedAt: string };
    return { number: i + 1, firstIndex: i, lastIndex: i, startedAt: segment.observedStartedAt, endedAt: segment.observedEndedAt };
  });
  // The history of submissions, by the ids and the times of this record.
  const events = submitted.map((revision, i) => {
    const id = `00000000-0000-4000-8000-0000000000b${i + 1}`;
    return { kind: "submission", id, attempt: i + 1, submissionId: id, revision, at: sessions[revision - 1]!.endedAt, afterDeadline: false, receipt: null };
  });
  await page.route("**/api/v1/student/assignments/" + ASSIGNMENT_ID + "/submission/history", r => r.fulfill({ json: { withdrawalAllowed: true, dueAt: DUE, events } }));
  await page.route("**/api/v1/teacher/assignments/" + ASSIGNMENT_ID + "/students/*/submission-history", r => r.fulfill({ json: { events } }));
  await page.route("**/api/v1/process-summary", r => {
    seen.summaries++;
    expect(r.request().postDataJSON()).toEqual({ documentId: workId });
    const first = sessions[0]!, last = sessions.at(-1)!;
    return r.fulfill({ json: {
      summaryFormat: "ductus-process-summary-v1",
      sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1, items: [{ from: first.startedAt, to: last.endedAt }] },
      pastes: { evidenceKind: "observed", listedAboveCharacters: PASTE_THRESHOLD, smallerCount: 0,
        listed: fixture.total === 5 ? [{ at: { from: last.startedAt, to: last.endedAt }, characters: PASTE_TEXT.length, origin: "not_observed" }] : [] },
      gaps: { evidenceKind: "observed", items: fixture.total === 2 ? [{ previousEndedAt: first.endedAt, nextStartedAt: last.startedAt }] : [] },
      recordState: fixture.total === 2 ? "has_gaps" : "complete",
    } });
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
    const marked = body.from === 0 && !restarted;
    const segments = record.segments.slice(body.from, end);
    if (mode === "tampered" && body.from === 0) segments[0] += " ";
    return r.fulfill({ json: {
      replayFormat: "ductus-evidence-replay-v1", segmentCount: record.segments.length, head: record.head,
      from: body.from, next: end < record.segments.length ? end : null, startDocument: body.from === 0 ? record.startDocument : null,
      segments, resumeDocuments: body.from === 0 ? record.resumeDocuments : {},
      ...(body.from === 0 ? { sessions } : {}),
      restores: marked ? record.restores ?? {} : {}, resolutions: marked ? record.resolutions ?? {} : {},
      suggestions: marked && mode === "foreign" ? { [record.head!.segmentHash]: Object.values(record.suggestions!)[0] }
        : marked ? record.suggestions ?? {} : {},
    } });
  });
  const path = "/aplikacija/" + (role === "student" ? "student/radni-prostor/" + ASSIGNMENT_ID : "nastavnik/rad/" + workId) + "/reprodukcija";
  return { seen, path };
}
