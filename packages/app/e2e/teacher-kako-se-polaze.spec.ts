import AxeBuilder from "@axe-core/playwright";
import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test } from "./fixtures/test";

const get = vectors.find((v) => v.route === "teacher.course-passing-rules.get" && v.name === "rules")!;
const { courseId } = get.request.params as { courseId: string };
const rules = get.response.body as { passingRules: unknown };
const error = (code: string, status: number) => ({ error: code, code, messageKey: "errors." + code, status, requestId: "req" });

async function signIn(page: import("@playwright/test").Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: {
    roles: ["teacher"], journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
    displayName: "Iva Izmišljena", institution: { slug: "izm", displayName: "Izmišljeni fakultet" },
  } }));
}

test("nastavnik s kartice kolegija otvara „Kako se polaže”, ispravlja unos i sprema", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await signIn(page);
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: { courses: [
    { id: courseId, name: "Izvorni kolegij", academicYear: "2026/2027", aiPolicy: "encouraged", assignments: [] },
  ] } }));
  const puts: unknown[] = [];
  await page.route("**/api/v1/teacher/courses/" + courseId + "/passing-rules", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { courseId, passingRules: null } });
    puts.push(route.request().postDataJSON());
    return route.fulfill({ json: { courseId, ...rules } });
  });

  // Daniel 9. 12.: the entry is on the course page, behind "Više za kolegij".
  await page.goto("/aplikacija/nastavnik/moji-kolegiji/" + courseId);
  await page.getByText("Više za kolegij", { exact: true }).click();
  const link = page.getByRole("link", { name: /^Kako se polaže, Izvorni kolegij/ });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp("/nastavnik/moji-kolegiji/" + courseId + "/kako-se-polaze$"));
  await expect(page.getByRole("heading", { name: "Kako se polaže", level: 1 })).toBeVisible();
  await expect(page.getByText("Za ovaj kolegij još nisu upisana pravila polaganja.")).toBeVisible();

  await page.getByRole("button", { name: "Dodaj element" }).click();
  await page.getByLabel("Naziv (element 1)").fill("Kolokvij 1");
  await page.getByLabel("Bodovi (element 1)").fill("30");
  await page.getByLabel("Udio u ocjeni, % (element 1)").fill("130");
  await page.getByLabel("Prag (element 1)").fill("40");
  await page.getByRole("button", { name: "Dodaj ocjenu" }).click();
  await page.getByLabel("Ocjena (red 1)").selectOption("2");
  await page.getByLabel("Najmanje bodova (red 1)").fill("50");
  const report = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(report.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);

  await page.getByRole("button", { name: "Spremi pravila" }).click();
  await expect(page.getByText("Unesite broj od 0 do 100.")).toBeVisible();
  await expect(page.getByText("Odaberite jedinicu praga.")).toBeVisible();
  expect(puts).toHaveLength(0);
  const invalid = new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect((await invalid).violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);

  await page.getByLabel("Udio u ocjeni, % (element 1)").fill("30");
  await page.getByLabel("Jedinica praga (element 1)").selectOption("points");
  await page.getByLabel("Prag (element 1)").fill("15");
  await page.getByRole("button", { name: "Spremi pravila" }).click();
  await expect(page.getByText("Spremljeno na poslužitelju.")).toBeVisible();
  expect(puts).toEqual([{
    elements: [{ name: "Kolokvij 1", points: 30, sharePercent: 30, threshold: 15, thresholdUnit: "points", week: null, date: null }],
    passThreshold: null, passThresholdUnit: null, signatureCondition: null, examCondition: null, partialValidity: null,
    gradeScale: [{ grade: "2", minPoints: 50 }],
  }]);
});

test("nenositelj kolegija ne dobiva obrazac (403), a poslužiteljev 422 se prikazuje riječima", async ({ page }) => {
  await signIn(page);
  await page.route("**/api/v1/teacher/courses/" + courseId + "/passing-rules", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ status: 403, json: error("forbidden", 403) });
    }
    return route.fulfill({ status: 422, json: error("invalid_input", 422) });
  });
  await page.goto("/aplikacija/nastavnik/moji-kolegiji/" + courseId + "/kako-se-polaze");
  await expect(page.getByRole("alert").filter({ hasText: "Pravila polaganja može mijenjati samo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Spremi pravila" })).toHaveCount(0);

  await page.unroute("**/api/v1/teacher/courses/" + courseId + "/passing-rules");
  await page.route("**/api/v1/teacher/courses/" + courseId + "/passing-rules", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { courseId, ...rules } });
    return route.fulfill({ status: 422, json: error("invalid_input", 422) });
  });
  await page.reload();
  await page.getByRole("button", { name: "Spremi pravila" }).click();
  await expect(page.getByText("Poslužitelj nije prihvatio pravila.")).toBeVisible();
  const report = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(report.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
});
