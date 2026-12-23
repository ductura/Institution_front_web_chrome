// ARH-S8c: one assignment whose names are not shown, as the server answers it: the first receipt and declaration
// routes give 503, the later ones give their "withheld" form. Invented people, works and courses only.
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

const COURSE = "00000000-0000-4000-8000-0000000000c1";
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

export async function withheldWork(page: Page, { ungraded = 0 }: { ungraded?: number } = {}) {
  await fakeServer(page, "teacher");
  const seen = { reveals: 0, lists: 0, receiptPdf: 0, refused: [] as string[] };
  let hidden = true;
  const rows = () => (hidden ? HIDDEN : SHOWN);
  await page.route("**/api/v1/teacher/access", (r) => r.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/courses", (r) => r.fulfill({ json: { courses: [{
    id: COURSE, name: "Kolegij A", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: ASSIGNMENT, title: "Lokalni mediji", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z",
      dueAt: "2026-12-20T22:59:00.000Z", currentVersion: 1, enrolledStudents: 2 }],
  }] } }));

  const assignment = `**/api/v1/teacher/assignments/${ASSIGNMENT}`;
  await page.route(`${assignment}/submissions`, (r) => {
    seen.lists += 1;
    return r.fulfill({ json: { submissions: rows().map(({ studentId, documentId }) =>
      ({ studentId, documentId, submitted: true, revision: 3, requestedMinute: MINUTE, afterDeadline: false })) } });
  });
  await page.route(`${assignment}/overview`, (r) => r.fulfill({ json: { students: rows().map(({ studentId, givenName, familyName }) =>
    ({ studentId, givenName, familyName, groupName: null, submitted: true, requestedMinute: MINUTE, afterDeadline: false, evidenceRecord: "continuous" })) } }));
  await page.route(`${assignment}/submission-ids`, (r) => r.fulfill({ json: { items: rows().map(({ documentId }, i) =>
    ({ documentId, revision: 3, submissionId: `00000000-0000-4000-8000-00000000000${i + 1}` })) } }));
  await page.route(`${assignment}/grade`, (r) => r.fulfill({ json: { eligible: true } }));
  await page.route(`${assignment}/anonymous-grading`, (r) => r.fulfill({ json: {
    ...vector("teacher.anonymous-grading.get", "hidden"), state: hidden ? "hidden" : "revealed", ungradedCount: hidden ? ungraded : 0,
  } }));
  await page.route(`${assignment}/anonymous-grading/reveal`, (r) => {
    seen.reveals += 1;
    hidden = false;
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
  await page.route(`${student}/submission-history-v2`, (r) => r.fulfill({ json: vector("teacher.submission-history-second.get", "withheld") }));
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
  await page.route(`**/api/v1/live/${DOCUMENT}`, (r) => r.fulfill({
    contentType: "application/json", body: TEXT, headers: { etag: `"${createHash("sha256").update(TEXT).digest("hex")}"`, "ductus-live-state": "submitted" },
  }));
  // What the other screens of this work ask for besides its versions.
  await page.route(`${work}/compare?*`, (r) => r.fulfill({ json: vector("work.compare.get", "diff") }));
  await page.route(`${work}/consultation-records`, (r) => r.fulfill({ json: vector("work.consultation-records.get", "empty") }));
  await page.route(`${work}/consultation-slots`, (r) => r.fulfill({ json: vector("work.consultation-slots.get", "empty") }));
  await page.route(`${work}/consultation-slot-details`, (r) => r.fulfill({ json: vector("work.consultation-slot-details.get", "empty") }));
  await page.route(`**/api/v1/teacher/works/${DOCUMENT}/submission-versions/9`, (r) => r.fulfill({ json: {
    revision: 9, round: 2, current: true, document: TEXT.replace(LIVE, EARLIER),
  } }));
  await page.route(`${work}/interview`, (r) => r.fulfill({ json: vector("work.interview.get", "prepared") }));
  await page.route(`${work}/milestones`, (r) => r.fulfill({ json: { milestones: [] } }));
  await page.route("**/api/v1/comments/list", (r) => r.fulfill({ json: { comments: [] } }));
  await page.route("**/api/v1/revision-requests/list", (r) => r.fulfill({ json: { requests: [] } }));
  await page.route("**/api/v1/evidence/replay", (r) => r.fulfill({ json: {
    replayFormat: "ductus-evidence-replay-v1", segmentCount: 0, head: null,
    from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {},
  } }));
  return seen;
}
