// NF-N-ISVU-OCJ-WEB: the teacher's grade export to the trial ISVU over a fake institution server: typed grades, a preview that
// sends nothing, the confirmation sentence, the same request key after an unclear answer, and axe finds nothing blocking.
// Invented people and ids only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { BLOCKING, settle, WCAG_TAGS } from "./a11y/check";
import { COURSE_ID, fakeServer } from "./a11y/fake-server";

const EXPORT_ID = "5b1f2c3d-0000-4000-8000-000000000002";
const S1 = "5b1f2c3d-0000-4000-8000-0000000000a1";
const S2 = "5b1f2c3d-0000-4000-8000-0000000000a2";
const person = (studentId: string, givenName: string, familyName: string) => ({ studentId, givenName, familyName, groupName: null, assignments: [] });
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function routes(page: Page, confirmAnswers: ("unclear" | "ok")[]) {
  await fakeServer(page, "teacher");
  const seen = { previews: 0, keys: [] as string[] };
  await page.route(`**/api/v1/teacher/courses/${COURSE_ID}/students`, (route) => route.fulfill(json({ students: [person(S2, "Eva", "Čular"), person(S1, "Ivo", "Babić")] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE_ID}/isvu-grades/preview`, (route) => {
    seen.previews += 1;
    return route.fulfill(json({
      exportId: EXPORT_ID, mode: "mock", expiresAt: "2026-12-20T10:00:00.000Z", counts: { ready: 2, notEnrolled: 0 },
      rows: [{ studentId: S1, grade: 4, rowStatus: "ready" }, { studentId: S2, grade: 3, rowStatus: "ready" }],
    }));
  });
  await page.route(`**/api/v1/teacher/courses/${COURSE_ID}/isvu-grades/${EXPORT_ID}/confirm`, (route) => {
    seen.keys.push((route.request().postDataJSON() as { requestKey: string }).requestKey);
    const answer = confirmAnswers.shift() ?? "ok";
    return route.fulfill(answer === "unclear"
      ? json({ code: "unavailable" }, 503)
      : json({ sent: 2, mode: "mock", confirmedAt: "2026-12-19T10:00:00.000Z", replayed: seen.keys.length > 1 }));
  });
  return seen;
}

async function blocking(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

const open = async (page: Page) => {
  await page.goto(`/aplikacija/nastavnik/moji-kolegiji/${COURSE_ID}/izvoz-ocjena-u-isvu`);
  await expect(page.getByRole("heading", { level: 1, name: "Izvoz ocjena u ISVU (probni izvor)" })).toBeVisible();
  await expect(page.getByLabel("Ocjena za Babić Ivo")).toBeVisible();
};

test("a typed grade is previewed, then sent only after the confirmation, and an unclear answer repeats the same key", async ({ page }) => {
  const seen = await routes(page, ["unclear", "ok"]);
  await open(page);
  const rows = page.locator("tbody th");
  await expect(rows).toHaveText(["Babić Ivo", "Čular Eva"]);
  await page.getByLabel("Šifra kolegija u izvoru").fill("K1");
  await page.getByLabel("Ocjena za Babić Ivo").fill("4");
  await page.getByLabel("Ocjena za Čular Eva").fill("3");
  await page.getByRole("button", { name: "Pregledaj izvoz" }).click();
  await expect(page.getByText("Spremno za slanje: 2. Nije upisano u izvoru: 0.")).toBeVisible();
  expect(seen.keys).toEqual([]); // nothing is sent by a preview
  await page.getByRole("button", { name: "Potvrdi i pošalji" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Potvrđujem da su ove ocjene moje")).toBeVisible();
  expect(seen.keys).toEqual([]);
  await dialog.getByRole("button", { name: "Potvrdi i pošalji" }).click();
  await expect(dialog.getByText("Slanje nije potvrđeno")).toBeVisible();
  await dialog.getByRole("button", { name: "Potvrdi i pošalji" }).click();
  await expect(page.getByText("Poslano ocjena: 2")).toBeVisible();
  expect(seen.keys).toHaveLength(2);
  expect(seen.keys[0]).toBe(seen.keys[1]);
});

test("axe finds nothing blocking in either theme, on the entry and on the preview", async ({ page }) => {
  await routes(page, []);
  await open(page);
  await page.getByLabel("Šifra kolegija u izvoru").fill("K1");
  await page.getByLabel("Ocjena za Babić Ivo").fill("4");
  await page.getByRole("button", { name: "Pregledaj izvoz" }).click();
  await expect(page.getByRole("button", { name: "Potvrdi i pošalji" })).toBeVisible();
  for (const theme of ["dark", "light"]) {
    await page.locator("html").evaluate((html, value) => html.setAttribute("data-theme", value), theme);
    expect(await blocking(page), theme).toEqual([]);
  }
});
