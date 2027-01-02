// 5-M21: a submission after the deadline, with how late it was and the rule that stood then, in the student's own list
// and in the teacher's history. The server is the VIZ "puno" scenario over the contract's vectors; invented data only.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const LATE = "00000000-0000-4000-8000-0000000000e1", FIRST = "00000000-0000-4000-8000-0000000000e0";
const DUE = "2026-11-01T22:59:00.000Z", AT = "2026-11-02T10:30:01.000Z";
const events = [
  { kind: "submission", id: FIRST, submissionId: FIRST, attempt: 1, revision: 4, at: "2026-10-30T10:00:00.000Z", afterDeadline: false, receipt: null },
  { kind: "submission", id: LATE, submissionId: LATE, attempt: 2, revision: 6, at: AT, afterDeadline: true, receipt: null },
];
const submissions = [{ submissionId: LATE, attempt: 2, requestedAt: AT, dueAt: DUE, lateBySeconds: 41_461,
  rule: { lateSubmissionAllowed: true, consequence: "Najviša ocjena je dovoljan.", setAt: "2026-10-01T08:00:00.000Z" } }];

async function open(page: Page, role: "student" | "teacher") {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path.endsWith("/submission/history")) return route.fulfill({ json: { withdrawalAllowed: false, dueAt: DUE, events } });
    if (path.endsWith("/submission-history")) return route.fulfill({ json: { events } });
    if (path.endsWith("/late-submissions")) return route.fulfill({ json: role === "teacher" ? { withheld: false, submissions } : { submissions } });
    const result = server.answer(role, req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  if (role === "student") {
    await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
    return page.getByTestId("my-submissions");
  }
  await page.goto(`/aplikacija/nastavnik/zadatak/${T1}/predaje`);
  await page.locator('summary[aria-label^="Više radnji:"]').first().click();
  await page.getByRole("button", { name: /^Povijest predaja:/ }).first().click();
  return page.getByRole("list", { name: "Predaje i povlačenja" });
}

for (const role of ["student", "teacher"] as const) {
  for (const width of [390, 1440]) {
    test(`${role}: the late submission says how late it was and under which rule (${width} px)`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      const list = await open(page, role);
      const late = list.locator("[data-late]");
      await expect(late).toHaveCount(1);
      await expect(late).toContainText("Predano 11 sati i 31 minutu nakon roka.");
      await expect(late).toContainText("predaja nakon roka je dopuštena.");
      await expect(late).toContainText("Posljedica: Najviša ocjena je dovoljan.");
      expect(await late.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await page.evaluate(() => window.scrollTo(0, 0));
        await axe(page, info, `kasna-predaja-${role}-${width}-${theme}`);
      }
    });
  }
}
