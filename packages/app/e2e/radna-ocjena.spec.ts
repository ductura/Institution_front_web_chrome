import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";

import { expect, test } from "./fixtures/test";
import { openWorkFolds } from "./fixtures/folds";
import { workGradeHr as t } from "../src/host/teacher/work/rubric/messages.hr";

// NF-N-OCJENA-WEB: the working grade of a work on a stand-in API. Invented work and people only.
const ASSIGNMENT = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c6a";
const DOCUMENT = "dokument-izmisljenog-rada-ocjena";
type Vector = { route: string; name: string; response?: { body?: Record<string, unknown> } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
const teacherProfile = vectors.find(({ route, name }) => route === "profile.me.get" && name === "teacher-without-name")?.response?.body;

const entry = (over: object) => ({ id: "11111111-1111-4111-8111-111111111111", grade: "3", previousGrade: null, reason: null, published: false, justificationId: null, authorId: "aaaaaaaa-0000-4000-8000-000000000009", recordedAt: "2026-12-01T10:00:00.000Z", ...over });

test("nastavnik upisuje radnu ocjenu, vidi povijest, a ocjena je označena kao radna", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: { ...teacherProfile, roles: ["teacher"] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/teacher/access", (route) => route.fulfill({ json: { access: "allowed", scope: "a".repeat(64) } }));
  await page.route("**/api/v1/teacher/works/" + DOCUMENT, (route) => route.fulfill({ json: {
    documentId: DOCUMENT, studentId: "aaaaaaaa-0000-4000-8000-000000000001", studentName: "Ivana Izmišljena",
    assignmentId: ASSIGNMENT, state: "predano", prevDocumentId: null, nextDocumentId: null,
  } }));
  let current: ReturnType<typeof entry> | null = null;
  const history: ReturnType<typeof entry>[] = [];
  const sent: unknown[] = [];
  await page.route("**/api/v1/teacher/works/" + DOCUMENT + "/grade", async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { grade: string; reason: string | null; publish: boolean };
      sent.push(body);
      current = entry({ id: `22222222-2222-4222-8222-22222222222${history.length}`, grade: body.grade, previousGrade: current?.grade ?? null, reason: body.reason, published: body.publish, recordedAt: `2026-12-0${history.length + 2}T10:00:00.000Z` });
      history.push(current);
    }
    await route.fulfill({ json: { official: false, current, shown: current, history } });
  });
  await page.goto("/aplikacija/nastavnik/rad/" + DOCUMENT);
  await openWorkFolds(page);
  const card = page.getByRole("region", { name: t.heading });
  await expect(card.getByText(t.note)).toBeVisible();
  await expect(card.getByText(t.none)).toBeVisible();

  await card.getByRole("radio", { name: t.gradeNames["3"]! }).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.saved)).toBeVisible();

  await card.getByRole("radio", { name: t.gradeNames["4"]! }).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.errors.reasonNeeded)).toBeVisible();
  await card.getByLabel(t.reasonLabel).fill("Dorađen zaključak.");
  await card.getByLabel(t.publish).check();
  await card.getByRole("button", { name: t.save }).click();
  await expect(card.getByText(t.saved)).toBeVisible();
  expect(sent).toEqual([
    { grade: "3", reason: null, publish: false },
    { grade: "4", reason: "Dorađen zaključak.", publish: true },
  ]);
  await expect(card.getByText("Razlog: Dorađen zaključak.")).toBeVisible();
  await expect(card.locator("ul li")).toHaveCount(2);

  const results = await new AxeBuilder({ page }).include("section[aria-label='" + t.heading + "']").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations).toEqual([]);
});
