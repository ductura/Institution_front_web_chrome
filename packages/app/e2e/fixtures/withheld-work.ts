import { teacherLiveHeaders } from "./submitted-work";
// ARH-S8c: one assignment whose names are not shown, as the server answers it: the first route of every
// read gives 503, the later one its form without names and times. Invented people, works and courses only.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../../editor-core/src/document/document/revision-zero";
import { fakeServer } from "../a11y/fake-server";

type Vector = { route: string; name: string; response: { body: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(
  new URL("../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8",
)) as Vector[];
const vector = (route: string, name: string) => {
  const found = vectors.find((v) => v.route === route && v.name === name);
  if (!found) throw new Error(`Missing contract vector: ${route}/${name}`);
  return found.response.body;
};

export const COURSE = "00000000-0000-4000-8000-0000000000c1";
const declaration = vector("teacher.declaration-fourth.get", "withheld");
/** The withheld declaration of the contract names its assignment, so the whole fixture uses that one. */
export const ASSIGNMENT = (declaration.payload as { assignmentId: string }).assignmentId;

type Row = { studentId: string; documentId: string; givenName: string | null; familyName: string | null };
const row = (n: number, documentId: string, givenName: string | null, familyName: string | null): Row =>
  ({ studentId: `${String(n).repeat(8)}-0000-4000-8000-000000000001`, documentId, givenName, familyName });
/** While the names are not shown every id is another one than after they are. */
const HIDDEN = [row(7, "sifrirani-rad-0001", null, null), row(8, "sifrirani-rad-0002", null, null)];
const SHOWN = [row(1, "izmisljeni-rad-0001", "Demo", "Kompost"), row(2, "izmisljeni-rad-0002", "Demo", "Vrt")];
export const DOCUMENT = HIDDEN[0]!.documentId;
export const NAMES = ["Kompost", "Vrt"] as const;

/** The rows of the contract's list, with the revisions of this fixture: two hand-ins without a time and a saved point. */
const VERSIONS = (() => {
  const [submission, , checkpoint] = vector("work.versions-second.get", "names-hidden").versions as Record<string, unknown>[];
  return [{ ...submission, revision: 3 }, { ...checkpoint, revision: 2 }, { ...submission, revision: 1 }];
})();
const manuscript = JSON.parse(REVISION_ZERO_JCS);
export const LIVE = "Ogledni odlomak o gradskim vrtovima.";
export const EARLIER = "Predani odlomak o gradskim vrtovima.";
manuscript.nodes[0].children = [{ type: "text", marks: [], text: LIVE }];
const TEXT = canonicalizeJcs(manuscript);

const MINUTE = "2026-12-15T21:30:00.000Z";
const unavailable = { status: 503, json: vector("teacher.submission-receipt-second.get", "unavailable") };

/** `before`: the names are still shown and both works are only begun; `seen.handIn()` then submits them. */
export async function withheldWork(page: Page, { ungraded = 0, before = false }: { ungraded?: number; before?: boolean } = {}) {
  await fakeServer(page, "teacher");
  let handedIn = !before;
  const seen = { handIn: () => { handedIn = true; }, turnedOn: [] as unknown[], reveals: 0, lists: 0, receiptPdf: 0, refused: [] as string[] };
  let hidden = !before;
  let revealed = false;
  const rows = () => (hidden ? HIDDEN : SHOWN);
  await page.route("**/api/v1/teacher/access", (r) => r.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/courses", (r) => r.fulfill({ json: { courses: [{
    id: COURSE, name: "Kolegij A", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: ASSIGNMENT, title: "Lokalni mediji", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z",
      dueAt: "2026-12-20T22:59:00.000Z", currentVersion: 1, enrolledStudents: 2 }],
  }] } }));

  const assignment = `**/api/v1/teacher/assignments/${ASSIGNMENT}`;
  // The five teacher reads that close while the names are not shown, each with the second route that stays open.
  const pair = (first: string, second: string, open: () => object, later: () => object = open) => Promise.all([
    page.route(first, (r) => {
      if (!hidden) return r.fulfill({ json: open() });
      seen.refused.push(first.endsWith("*") ? "submission-detail" : first.split("/").at(-1)!);
      return r.fulfill(unavailable);
    }),
    page.route(second, (r) => r.fulfill({ json: later() })),
  ]);
  const minute = () => (hidden || !handedIn ? null : MINUTE);
  const late = () => (hidden || !handedIn ? null : false);
  const submitted = () => rows().map(({ studentId, documentId }) =>
    ({ studentId, documentId, submitted: handedIn, revision: handedIn ? 3 : null, requestedMinute: minute(), afterDeadline: late() }));
  await pair(`${assignment}/submissions`, `${assignment}/submissions-v3`, () => {
    seen.lists += 1;
    return { submissions: submitted() };
  }, () => {
    seen.lists += 1;
    // Only the later route names the submission itself.
    return { submissions: submitted().map((work, i) => ({ ...work, submissionId: handedIn ? `00000000-0000-4000-8000-00000000000${i + 1}` : null })) };
  });
  await pair("**/api/v1/teacher/assignment-submissions", "**/api/v1/teacher/assignment-submissions-v2",
    () => ({ assignments: [{ assignmentId: ASSIGNMENT, submissions: submitted() }] }));
  await pair(`${assignment}/overview`, `${assignment}/overview-v2`, () => ({ students: rows().map(({ studentId, givenName, familyName }) =>
    ({ studentId, givenName, familyName, groupName: null, submitted: handedIn, requestedMinute: minute(), afterDeadline: late(), evidenceRecord: hidden || !handedIn ? null : "continuous" })) }));
  await pair(`${assignment}/follow-up`, `${assignment}/follow-up-v2`, () => ({ students: rows().map(({ studentId }, i) => (hidden
    ? { studentId, withheld: true, revisionState: i ? null : "open", openRevisionCount: i ? 0 : 1 }
    : { studentId, noticeReadAt: null, noticeAcknowledgedAt: null, noticeVersionNo: null, revisionState: null, revisionChangedAt: null, openRevisionCount: 0 })) }));
  await pair(`${assignment}/submissions/*`, `${assignment}/submissions/*/detail-v2`,
    () => ({ studentId: rows()[0]!.studentId, revision: 3, late: late(), document: TEXT }));
  // What the page of the assignment and its deadline extensions ask for besides the hand-ins.
  await page.route(`${assignment}/deadline-extensions`, (r) => r.fulfill({ json: { extensions: [] } }));
  await page.route(`${assignment}/late-submission-exceptions`, (r) => r.fulfill({ json: { exceptions: [] } }));
  await page.route(`${assignment}/extension-requests-v2`, (r) => r.fulfill({ json: { requests: [] } }));
  await page.route(`**/api/v1/institution/assignments/${ASSIGNMENT}`, (r) => r.fulfill({ json: {
    ...vector("institution.assignment.get", "current"), assignmentId: ASSIGNMENT, courseId: COURSE, title: "Lokalni mediji",
  } }));
  await page.route(`${assignment}/submission-ids`, (r) => r.fulfill({ json: { items: rows().map(({ documentId }, i) =>
    ({ documentId, revision: 3, submissionId: `00000000-0000-4000-8000-00000000000${i + 1}` })) } }));
  await page.route(`${assignment}/grade`, (r) => r.fulfill({ json: { eligible: true } }));
  await page.route(`${assignment}/anonymous-grading-v2`, (r) => r.fulfill({ json: {
    ...vector("teacher.anonymous-grading-second.get", "hidden"),
    state: hidden ? "hidden" : revealed ? "revealed" : "off", ungradedCount: hidden && handedIn ? ungraded : 0, worksStarted: true,
  } }));
  await page.route(`${assignment}/anonymous-grading`, (r) => {
    seen.turnedOn.push(r.request().postDataJSON());
    if (handedIn) return r.fulfill({ status: 409, json: vector("teacher.anonymous-grading.put", "submitted") });
    hidden = true;
    return r.fulfill({ json: vector("teacher.anonymous-grading.put", "turn-on") });
  });
  await page.route(`${assignment}/anonymous-grading/reveal`, (r) => {
    seen.reveals += 1;
    hidden = false;
    revealed = true;
    return r.fulfill({ json: vector("teacher.anonymous-grading.reveal.post", "revealed") });
  });

  const { studentId } = HIDDEN[0]!;
  const student = `${assignment}/students/${studentId}`;
  await page.route(`${student}/**`, (r) => {
    if (/pdf/.test(r.request().url())) seen.receiptPdf += 1;
    return r.fulfill(unavailable);
  });
  await page.route(`${student}/submission-history`, (r) => {
    seen.refused.push("submission-history");
    return r.fulfill(unavailable);
  });
  await page.route(`${student}/submission-history-v3`, (r) => r.fulfill({ json: vector("teacher.submission-history-third.get", "withheld") }));
  await page.route(`${assignment}/merlin/roster`, (r) => r.fulfill(unavailable));
  await page.route(`${assignment}/merlin/roster-v2`, (r) => r.fulfill({ json: vector("teacher.merlin-roster-second.get", "withheld") }));
  await page.route(`${student}/submission-v2`, (r) => r.fulfill({ json: { ...vector("teacher.submission-receipt-second.get", "zadrzano"), revision: 3 } }));
  await page.route(`${student}/declaration-v4`, (r) => r.fulfill({ json: declaration }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}`, (r) => r.fulfill({ json: {
    documentId: DOCUMENT, studentId, studentName: null, assignmentId: ASSIGNMENT, state: "predano",
    prevDocumentId: null, nextDocumentId: HIDDEN[1]!.documentId,
  } }));
  // The first list of versions is closed while the names are not shown; the second one leaves the hand-in time out.
  const work = `**/api/v1/works/${DOCUMENT}`;
  await page.route(`${work}/versions`, (r) => {
    seen.refused.push("versions");
    return r.fulfill(unavailable);
  });
  await page.route(`${work}/versions-v2`, (r) => r.fulfill({ json: { versions: VERSIONS, nextBeforeRevision: null } }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/live`, (r) => !handedIn ? r.fulfill({ status: 204 }) : r.fulfill({
    contentType: "application/json", body: TEXT, headers: teacherLiveHeaders(`"${createHash("sha256").update(TEXT).digest("hex")}"`, 3, 2),
  }));
  // What the other screens of this work ask for besides its versions.
  await page.route(`${work}/compare?*`, (r) => r.fulfill({ json: vector("work.compare.get", "diff") }));
  await page.route(`${work}/consultation-records`, (r) => r.fulfill({ json: vector("work.consultation-records.get", "empty") }));
  await page.route(`${work}/consultation-slots`, (r) => r.fulfill({ json: vector("work.consultation-slots.get", "empty") }));
  await page.route(`${work}/consultation-slot-details`, (r) => r.fulfill({ json: vector("work.consultation-slot-details.get", "empty") }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/submission-versions/9`, (r) => r.fulfill({ json: {
    revision: 9, round: 2, current: true, document: TEXT.replace(LIVE, EARLIER),
  } }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/submissions/citation-styles`, (r) => r.fulfill({ json: { submissions: [
    { submissionId: "00000000-0000-4000-8000-0000000000f1", citationStyle: "fpzg" },
    { submissionId: "00000000-0000-4000-8000-0000000000f2", citationStyle: "apa" },
  ] } }));
  await page.route(`${work}/interview`, (r) => r.fulfill({ json: vector("work.interview.get", "prepared") }));
  await page.route(`${work}/milestones`, (r) => r.fulfill({ json: { milestones: [] } }));
  await page.route("**/api/v1/comments/list", (r) => r.fulfill({ json: { comments: [] } }));
  await page.route("**/api/v1/revision-requests/list", (r) => r.fulfill({ json: { requests: [] } }));
  // The bytes of the record name the work, so the server does not find it while the names are hidden.
  await page.route(`${work}/record-state`, (r) => hidden
    ? r.fulfill({ status: 404, json: { code: "not_found" } })
    : r.fulfill({ headers: { "cache-control": "no-store" }, json: { state: handedIn ? "complete" : "not_submitted", affected: null } }));
  await page.route("**/api/v1/evidence/replay", (r) => hidden ? r.fulfill({ status: 404, json: { error: "not_found" } }) : r.fulfill({ json: {
    replayFormat: "ductus-evidence-replay-v1", segmentCount: 0, head: null,
    from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {},
  } }));
  return seen;
}
