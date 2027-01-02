import { teacherLiveHeaders } from "./submitted-work";
// The teacher's "Sažetak procesa" of an invented work, with everything the page reads.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { V4_DOCUMENT_ID } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { ASSIGNMENT_ID, serveReplay } from "./replay-annotations";
import { expect, type Page } from "./test";
import { overviewReplay, overviewSummary, overviewText, serveOverviewReplay } from "./work-overview";

const VECTORS = JSON.parse(readFileSync(new URL("../../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as { route: string; name: string; response: { body: Record<string, unknown> } }[];
const vector = (route: string, name: string) => VECTORS.find((v) => v.route === route && v.name === name)!.response.body;
const COMPOSED = vector("work.origin-composition-second.get", "composed");

export async function openOverview(page: Page, plans?: Parameters<typeof overviewSummary>[0]) {
  const { path } = await serveReplay(page, "teacher", (await overviewReplay()).fixture);
  if (plans !== undefined) await serveOverviewReplay(page, plans);
  const { summary, details } = await overviewSummary(plans);
  await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
  await page.route("**/api/v1/process-summary/details", (r) => r.fulfill({ json: details }));
  await page.route("**/api/v1/works/*/origin-composition/v2", (r) => r.fulfill({ json: COMPOSED }));
  const { document: text, segments } = overviewText();
  const body = canonicalizeJcs(text);
  await page.route(`**/api/v1/teacher/works/${V4_DOCUMENT_ID}/live`, (r) => r.fulfill({ contentType: "application/json", body, headers: teacherLiveHeaders(`"${createHash("sha256").update(body).digest("hex")}"`, 22) }));
  await page.route("**/api/v1/works/*/origin-segments*", (r) => r.fulfill({ json: { revision: 22, segments, lektaEdits: [] } }));
  await page.route("**/api/v1/works/*/versions/22", (r) => r.fulfill({ json: { revision: 22, document: body } }));
  await page.route("**/api/v1/institution/assignments/*", (r) => r.fulfill({ json: { ...vector("institution.assignment.get", "current"), assignmentId: r.request().url().split("/").at(-1), wordMin: 1500, wordMax: 2500 } }));
  await page.route("**/submission-notes", (r) => r.fulfill({ json: { notes: [{ id: "6b1c2d3e-4f50-4a61-8b72-9c83d4e5f601", text: "U uvodu su bilješke s predavanja.", createdAt: "2026-11-26T09:15:00.000Z" }] } }));
  // The work of the approved sample.
  await page.route("**/api/v1/teacher/works/*", async (r) => { if (/\/works\/[^/]+$/.test(r.request().url())) return r.fulfill({ json: { ...vector("teacher.work.get", "middle-work"), documentId: V4_DOCUMENT_ID, assignmentId: ASSIGNMENT_ID, studentName: "Student Ogledni", prevDocumentId: null, nextDocumentId: null } }); return r.fallback(); });
  await page.route("**/api/v1/teacher/courses", (r) => r.fulfill({ json: { courses: [{ id: "00000000-0000-4000-8000-0000000000c1", name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
    assignments: [{ id: ASSIGNMENT_ID, title: "Lokalni mediji i izborna kampanja", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", currentVersion: 1, enrolledStudents: 1 }] }] } }));
  await page.goto(path.replace(/reprodukcija$/, "sazetak"));
  // 3-R11: on a phone the page opens short; the region is behind one button.
  if ((page.viewportSize()?.width ?? 1280) <= 600) await page.getByRole("button", { name: "Prikaži sve" }).click({ timeout: plans === undefined ? 5_000 : 90_000 });
  const region = page.getByRole("region", { name: "Kako je rad nastao" });
  // A long record is read and verified first.
  await expect(region.getByText("Upisano", { exact: true })).toBeVisible({ timeout: plans === undefined ? 5_000 : 90_000 });
  return region;
}
