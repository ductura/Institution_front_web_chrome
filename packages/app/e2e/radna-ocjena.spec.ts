import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";

import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { expect, test, type Page } from "./fixtures/test";
import { openWorkFolds } from "./fixtures/folds";
import { shownSubmissionHr as shown } from "../src/host/teacher/work/shown-submission.messages.hr";
import { workGradeHr as t } from "../src/host/teacher/work/rubric/messages.hr";
import { studentGradeHr as st } from "../src/host/student/rubric/messages.hr";
import { me } from "./fixtures/me";

// NF-N-OCJENA-WEB: the working grade of a work on a stand-in API. Invented work and people only.
const ASSIGNMENT = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c6a";
const DOCUMENT = "dokument-izmisljenog-rada-ocjena";
type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const receiptKeys = vectors.find(({ route, name }) => route === "evidence.open.post" && name === "opened")?.response?.body?.receiptKeys;
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;

// The submitted work the teacher grades is the signed receipt's own, and its text is on screen.
const signed = vectors.find(({ route, response }) => route === "teacher.submission-receipt.get" && response?.body?.state === "potvrdeno")!.response!.body as
  { receipt: { payload: { documentId: string; principalId: string; assignmentId: string; submissionId: string; revision: number } } };
const submitted = signed.receipt.payload;
const manuscript = JSON.parse(REVISION_ZERO_JCS);
manuscript.nodes[0].children = [{ type: "text", marks: [], text: "Ogledni odlomak o gradskim vrtovima." }];
const snapshot = canonicalizeJcs(manuscript);

async function submittedWork(page: Page, receipt: () => unknown = () => signed) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId, (route) => route.fulfill({ json: {
    documentId: submitted.documentId, studentId: submitted.principalId, studentName: "Ivana Ogledna",
    assignmentId: submitted.assignmentId, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  await page.route("**/api/v1/live/" + submitted.documentId, (route) => route.fulfill({
    contentType: "application/json", body: snapshot,
    headers: { etag: `"${createHash("sha256").update(snapshot).digest("hex")}"`, "ductus-live-state": "submitted" },
  }));
  await page.route("**/api/v1/works/" + submitted.documentId + "/versions*", (route) => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: submitted.revision, savedMinute: "2026-12-20T12:00:00.000Z", afterDeadline: false }],
    nextBeforeRevision: null,
  } }));
  await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/students/${submitted.principalId}/submission`,
    (route) => route.fulfill({ json: receipt() }));
}

const entry = (over: object) => ({ id: "11111111-1111-4111-8111-111111111111", grade: "3", previousGrade: null, reason: null, published: false, justificationId: null, authorId: "aaaaaaaa-0000-4000-8000-000000000009", recordedAt: "2026-12-01T10:00:00.000Z", ...over });

test("nastavnik upisuje radnu ocjenu, vidi povijest, a ocjena je označena kao radna", async ({ page }) => {
  await submittedWork(page);
  let current: ReturnType<typeof entry> | null = null;
  const history: ReturnType<typeof entry>[] = [];
  const sent: unknown[] = [];
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/grade", async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { grade: string; reason: string | null; publish: boolean };
      sent.push(body);
      current = entry({ id: `22222222-2222-4222-8222-22222222222${history.length}`, grade: body.grade, previousGrade: current?.grade ?? null, reason: body.reason, published: body.publish, recordedAt: `2026-12-0${history.length + 2}T10:00:00.000Z` });
      history.push(current);
    }
    await route.fulfill({ json: { official: false, current, shown: history.findLast((e) => e.published) ?? null, history } });
  });
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
  const card = page.getByRole("region", { name: t.heading });
  await expect(card.getByText(t.note)).toBeVisible();
  await expect(card.getByText(t.none)).toBeVisible();

  await card.getByRole("radio", { name: t.gradeNames["3"]! }).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.saved)).toBeVisible();
  await expect(card.getByText(t.savedUnseen)).toBeVisible();
  await expect(card.getByText(t.none)).toHaveCount(0);

  await card.getByRole("radio", { name: t.gradeNames["4"]! }).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.errors.reasonNeeded)).toBeVisible();
  await card.getByLabel(t.reasonLabel).fill("Dorađen zaključak.");
  await card.getByLabel(t.publish).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.saved)).toBeVisible();
  await expect(card.getByText(t.savedUnseen)).toHaveCount(0);
  expect(sent).toEqual([
    { grade: "3", reason: null, publish: false, expectedSubmissionId: submitted.submissionId },
    { grade: "4", reason: "Dorađen zaključak.", publish: true, expectedSubmissionId: submitted.submissionId },
  ]);
  await expect(card.getByText("Razlog: Dorađen zaključak.")).toBeVisible();
  await expect(card.locator("ul li")).toHaveCount(2);

  const results = await new AxeBuilder({ page }).include("section[aria-label='" + t.heading + "']").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});

test("nova predaja stigla prije spremanja: ocjena ostaje u obrascu, put vodi do nove predaje i ništa se ne šalje ponovno", async ({ page }) => {
  const newer = { ...signed, receipt: { ...signed.receipt, payload: { ...submitted, submissionId: "5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a02", revision: submitted.revision + 1 } } };
  let arrived = false;
  await submittedWork(page, () => arrived ? newer : signed);
  const sent: unknown[] = [];
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/grade", (route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: { official: false, current: null, shown: null, history: [] } });
    sent.push(route.request().postDataJSON());
    arrived = true;
    return route.fulfill({ status: 409, json: { error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409, requestId: "00000000-0000-4000-8000-000000000409" } });
  });
  await page.goto("/aplikacija/nastavnik/rad/" + submitted.documentId);
  await openWorkFolds(page);
  const card = page.getByRole("region", { name: t.heading });
  await card.getByRole("radio", { name: t.gradeNames["4"]! }).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(shown.new)).toBeVisible();
  await expect(card.getByRole("link", { name: shown.open })).toHaveAttribute("href", new RegExp(submitted.documentId));
  await expect(card.getByRole("radio", { name: t.gradeNames["4"]! })).toBeChecked();
  await expect(card.getByRole("button", { name: t.save })).toBeDisabled();
  expect(sent).toEqual([expect.objectContaining({ grade: "4", expectedSubmissionId: submitted.submissionId })]);
});

test("student prije objave ne vidi ništa, a nakon objave vidi radnu ocjenu i povijest", async ({ page }) => {
  const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d6a";
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({
    roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64),
  }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{
    id: COURSE, name: "Ogledni kolegij", assignments: [{ id: ASSIGNMENT, title: "Ogledni rad", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false, documentKind: "text", workKind: "spreadsheet" }],
  }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ASSIGNMENT, workState: "in_progress" }] } }));
  const sheet = '{"kind":"spreadsheet","schemaVersion":1,"sheets":[{"cells":{},"columns":10,"id":"00000000-0000-4000-8000-000000000000","name":"List1","rows":100}]}';
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: {
    status: "opened", documentId: DOCUMENT, evidenceProfileId: "standard-v1", currentRevision: 0,
    documentHash: "70f7ffa27faf9f771316120c2b2f94e351aed32af3b94177d4c85ff56b0066e4",
    headSegmentHash: null, lastSequenceTo: 0, document: Buffer.from(sheet).toString("base64"), receiptKeys,
    submitted: false, lastSignedAt: null, documentKind: "text", workKind: "spreadsheet",
  } }));
  await page.route("**/api/v1/works/*/rubric-publication", (route) => route.fulfill({ json: { publication: null } }));
  let published = false;
  const row = (id: string, grade: string, previousGrade: string | null, reason: string | null, publishedAt: string) =>
    ({ id, grade, previousGrade, reason, justificationId: "33333333-3333-4333-8333-333333333333", publishedAt });
  await page.route("**/api/v1/works/" + DOCUMENT + "/grade", (route) => route.fulfill({ json: published
    ? { official: false, grade: row("22222222-2222-4222-8222-222222222222", "5", "4", "Dorađen zaključak.", "2026-12-05T10:00:00.000Z"),
        history: [row("11111111-1111-4111-8111-111111111111", "4", null, null, "2026-12-01T10:00:00.000Z"), row("22222222-2222-4222-8222-222222222222", "5", "4", "Dorađen zaključak.", "2026-12-05T10:00:00.000Z")] }
    : { official: false, grade: null, history: [] } }));
  await page.goto("/aplikacija/student/radni-prostor/" + ASSIGNMENT);
  await expect(page.getByRole("heading", { name: st.heading })).toHaveCount(0);
  published = true;
  await page.reload();
  await expect(page.getByText(st.note)).toBeVisible();
  await expect(page.getByText("5 (izvrstan), prije: 4 (vrlo dobar)")).toBeVisible();
  await expect(page.getByText("Razlog: Dorađen zaključak.")).toBeVisible();
  await expect(page.locator("li", { hasText: "2026-12-01" })).toContainText("4 (vrlo dobar)");
  const results = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
});
