import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../../editor-core/src/document/document/revision-zero";
import type { Page } from "./test";

// A submitted work on a stand-in API, as the teacher's page reads it: the text on screen, its submitted version and
// the signed receipt all name one submission. A teacher action is offered only once those agree.
type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;

// The submitted work the teacher grades is the signed receipt's own, and its text is on screen.
export const signed = vectors.find(({ route, response }) => route === "teacher.submission-receipt.get" && response?.body?.state === "potvrdeno")!.response!.body as
  { receipt: { payload: { documentId: string; principalId: string; assignmentId: string; submissionId: string; revision: number } } };
export const submitted = signed.receipt.payload;
const manuscript = JSON.parse(REVISION_ZERO_JCS);
manuscript.nodes[0].children = [{ type: "text", marks: [], text: "Ogledni odlomak o gradskim vrtovima." }];
const snapshot = canonicalizeJcs(manuscript);

export const teacherLiveHeaders = (etag: string, revision: number, attempt = 1) => ({
  etag, "ductus-live-state": "submitted", "ductus-live-revision": String(revision), "ductus-live-attempt": String(attempt),
});
export const teacherSharedHeaders = (etag: string, revision: number) => ({
  etag, "ductus-live-state": "shared", "ductus-live-revision": String(revision),
});

export async function submittedWork(page: Page, receipt: () => unknown = () => signed) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId, (route) => route.fulfill({ json: {
    documentId: submitted.documentId, studentId: submitted.principalId, studentName: "Ivana Ogledna",
    assignmentId: submitted.assignmentId, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/live", (route) => route.fulfill({
    contentType: "application/json", body: snapshot,
    headers: teacherLiveHeaders(`"${createHash("sha256").update(snapshot).digest("hex")}"`, submitted.revision),
  }));
  await page.route("**/api/v1/works/" + submitted.documentId + "/versions*", (route) => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: submitted.revision, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/students/${submitted.principalId}/submission`,
    (route) => route.fulfill({ json: receipt() }));
}
