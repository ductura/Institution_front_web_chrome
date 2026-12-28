// OS-3: the fourth step names the verified spreadsheet and never silently switches versions.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { axe, setTheme } from "./a11y/check";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const assignmentId = "00000000-0000-4000-8000-0000000000a1";
const documentId = "ogledni-rad";
const dueAt = "2099-12-15T22:59:00.000Z";
const courseId = "00000000-0000-4000-8000-0000000000b1";
const title = "Troškovi školskog vrta";
const work = { workId: documentId, assignmentId, assignmentTitle: title, courseId, courseName: "Vrtovi",
  academicYear: "2026/2027", dueAt, state: "in_progress", submittedAt: null, language: "hr", workKind: "spreadsheet" };
type Vector = { route: string; name: string; response: { body: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const opened = vectors.find((v) => v.route === "evidence.open.post" && v.name === "opened-spreadsheet-work-kind")!.response.body;
const declaration = vectors.find((v) => v.route === "student.declaration-third.get" && v.name === "success")!.response.body;
const text = atob(String(opened.document)).replace('"cells":{}', '"cells":{"A1":{"value":8},"B1":{"formula":"=A1*2","value":null}}');

async function visit(page: Page) {
  let revision = 3;
  const posts: unknown[] = [];
  await page.route("**/api/v1/me", (r) => r.fulfill({ json: me({ roles: ["student"] }) }));
  await page.route("**/api/v1/student/assignments", (r) => r.fulfill({ json: { courses: [{ id: courseId, name: "Vrtovi",
    assignments: [{ id: assignmentId, title, dueAt, noticeFirst: false, workKind: "spreadsheet", documentKind: "text" }] }] } }));
  await page.route("**/api/v1/student/assignment-work", (r) => r.fulfill({ json: { assignments: [{ assignmentId, workState: "in_progress" }] } }));
  await page.route("**/api/v1/student/works", (r) => r.fulfill({ json: { works: [{ ...work, revision }] } }));
  await page.route("**/declaration-v3", (r) => r.fulfill({ json: { ...declaration, currentRevision: revision, declarationRequired: false, currentForm: null } }));
  await page.route("**/api/v1/evidence/open", (r) => r.fulfill({ json: { ...opened, documentId, currentRevision: revision,
    document: btoa(text), documentHash: createHash("sha256").update(text).digest("hex"), headSegmentHash: "e".repeat(64), lastSequenceTo: revision } }));
  await page.route("**/api/v1/submission/v4", (r) => {
    posts.push(r.request().postDataJSON());
    return r.fulfill({ status: 409, json: { status: "stale_revision", currentRevision: 4 } });
  });
  await page.goto(`/aplikacija/student/radni-prostor/${assignmentId}/predaja/slanje`);
  return { posts, advance: () => { revision++; } };
}

for (const width of [390, 1440]) test(`spreadsheet submission at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 });
  const { posts, advance } = await visit(page);
  const submit = page.getByRole("button", { name: "Predaj rad", exact: true });
  await expect(submit).toBeEnabled();
  await setTheme(page, width === 390 ? "light" : "dark");
  await axe(page, info, "sheet-submit");
  await submit.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Predati tablicu?" });
  await expect(dialog).toContainText("V3");
  await axe(page, info, "sheet-confirm");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(posts).toHaveLength(0);
  await submit.click();
  await expect(dialog).toBeVisible();
  if (width === 390) advance();
  await dialog.getByRole("button", { name: "Predaj rad" }).click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toEqual(width === 390 ? [] : [{ documentId, revision: 3 }]);
});

test("an open grid in another tab can have a draft outside the journal", async ({ page }) => {
  const { posts } = await visit(page);
  const submit = page.getByRole("button", { name: "Predaj rad", exact: true });
  await expect(submit).toBeEnabled();
  await submit.click();
  const dialog = page.getByRole("dialog", { name: "Predati tablicu?" });
  await expect(dialog).toBeVisible();
  const writer = await page.context().newPage();
  await writer.goto("/aplikacija/robots.txt");
  await writer.evaluate((name) => new Promise<void>((ready) => {
    void navigator.locks.request(name, () => {
      ready();
      return new Promise<void>(() => {}); // The writer's page owns the lock until it closes.
    });
  }), `ductus-journal:${"a".repeat(64)}:${documentId}`);
  await dialog.getByRole("button", { name: "Predaj rad" }).click();
  await expect(page.getByText(/Tablica je otvorena u drugoj kartici/)).toBeVisible();
  expect(posts).toHaveLength(0);
  await writer.close();
});
