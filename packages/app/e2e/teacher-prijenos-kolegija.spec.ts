import AxeBuilder from "@axe-core/playwright";
import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test } from "./fixtures/test";

const vector = vectors.find((item) => item.route === "teacher.course-assignments-copy.post" && item.name === "copy")!;
const { courseId } = vector.request.params as { courseId: string };
const { targetCourseId } = vector.request.body as { targetCourseId: string };
const response = vector.response.body as { copies: { sourceId: string; id: string }[] };
const tasks = response.copies.map((copy, i) => ({
  id: copy.sourceId, title: "Izmišljeni zadatak " + (i + 1), workType: "essay",
  opensAt: "2026-03-15T08:00:00.000Z", dueAt: "2026-03-28T15:15:00.000Z", currentVersion: 1, enrolledStudents: 2,
}));

test("nastavnik s kartice prenosi zadatke i otvara popis potvrđenih kopija", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: {
    roles: ["teacher"], journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
    displayName: "Iva Izmišljena", institution: { slug: "izm", displayName: "Izmišljeni fakultet" },
  } }));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: { courses: [
    { id: courseId, name: "Izvorni kolegij", academicYear: "2026/2027", aiPolicy: "encouraged", assignments: tasks },
    { id: targetCourseId, name: "Novi kolegij", academicYear: "2027/2028", aiPolicy: "encouraged", assignments: [] },
  ] } }));
  const posted: unknown[] = [];
  await page.route("**/api/v1/teacher/courses/" + courseId + "/assignments-copy", (route) => {
    posted.push(route.request().postDataJSON());
    if (posted.length === 1) return route.fulfill({ status: 503, json: {
      error: "unavailable", code: "unavailable", messageKey: "errors.notFound", status: 503, requestId: "req",
    } });
    return route.fulfill({ status: 201, json: response });
  });

  // Daniel 9. 12.: the entry is on the course page, behind "Više za kolegij".
  await page.goto("/aplikacija/nastavnik/moji-kolegiji/" + courseId);
  await page.getByText("Više za kolegij", { exact: true }).click();
  const link = page.getByRole("link", { name: "Prenesi zadatke u drugi kolegij" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp("/nastavnik/moji-kolegiji/" + courseId + "/prijenos-zadataka$"));
  await expect(page.getByRole("heading", { name: "Prijenos zadataka" })).toBeVisible();
  const target = page.getByRole("combobox", { name: "Ciljni kolegij" });
  await expect(target.locator("option", { hasText: "Izvorni kolegij" })).toHaveCount(0);
  await target.selectOption(targetCourseId);
  await expect(page.getByRole("spinbutton", { name: "Pomak rokova u danima" })).toHaveValue("364");
  const preview = page.getByRole("list", { name: "Pregled rokova" });
  await expect(preview.getByRole("listitem")).toHaveCount(tasks.length);
  await expect(preview.getByText("27. ožujka 2027. u 16:15").first()).toBeVisible();
  const report = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(report.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);

  await page.getByRole("button", { name: "Potvrdi prijenos" }).click();
  const retry = page.getByRole("button", { name: "Pokušaj prijenos ponovno" });
  await expect(retry).toBeVisible();
  await page.reload();
  await expect(retry).toBeVisible();
  await expect(target).toHaveValue(targetCourseId);
  await expect(target).toBeDisabled();
  await expect(page.getByRole("spinbutton", { name: "Pomak rokova u danima" })).toHaveValue("364");
  expect(posted).toHaveLength(1);
  await retry.click();
  await expect(page.getByText("Prijenos je potvrđen.")).toBeVisible();
  expect(posted).toHaveLength(2);
  expect(posted[1]).toEqual(posted[0]);
  expect(posted[0]).toEqual({
    targetCourseId, shiftDays: 364, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  for (const [i, copy] of response.copies.entries()) {
    await expect(page.getByRole("link", { name: tasks[i]!.title })).toHaveAttribute("href", "/aplikacija/nastavnik/zadatak/" + copy.id + "/uredi");
  }
});
