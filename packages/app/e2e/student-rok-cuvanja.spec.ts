// R-49, R-117: "Moja arhiva" says the retention rule bound at the last submission of each work, apart from the planned
// day of deletion, and only when asked. Every person, course and identifier here is invented; the server is faked.
import { axe, setTheme } from "./a11y/check";
import { me } from "./fixtures/me";
import { expect, test } from "./fixtures/test";

const id = (n: number) => `7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${String(n).padStart(2, "0")}`;
test.use({ deviceScaleFactor: 2 });
const work = (n: number, assignmentTitle: string, deletesOn: string | null) => ({
  workId: id(n), workKind: "text", assignmentId: id(50 + n), assignmentTitle, courseId: id(90), courseName: "Ogledni kolegij medija", academicYear: "2026/2027",
  submissions: [{ submittedAt: "2026-11-30T09:15:00.000Z", afterDeadline: false, withdrawn: false }], deletesOn,
});

for (const width of [360, 390, 1440]) for (const theme of ["light", "dark"] as const)
  test(`the rule of each submitted work is read on demand (${width} px, ${theme})`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const asked: string[] = [];
    await page.route("**/api/v1/me", (route) => route.fulfill({
      json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { displayName: "Ogledni fakultet" } }),
    }));
    await page.route("**/api/v1/student/archive", (route) => route.fulfill({ json: { works: [work(1, "Esej o oglednom gradu", "2032-01-01"), work(2, "Osvrt na ogledni film", null)] } }));
    await page.route("**/api/v1/works/*/retention", (route) => {
      const documentId = new URL(route.request().url()).pathname.split("/").at(-2)!;
      asked.push(documentId);
      return route.fulfill({ json: { deletionByRule: false, retention: documentId === id(1)
        ? { state: "bound", kind: "years", years: 5, starts: "created", listName: "Ogledni popis gradiva", listMark: "8.1.3" }
        : { state: "not_set" } } });
    });
    await page.goto("/aplikacija/student/moji-zadaci/arhiva");
    await setTheme(page, theme);
    const first = page.getByRole("listitem").filter({ hasText: "Esej o oglednom gradu" });
    const second = page.getByRole("listitem").filter({ hasText: "Osvrt na ogledni film" });
    await expect(first.locator("summary", { hasText: "Pravilo čuvanja" })).toBeVisible();
    expect(asked).toEqual([]);
    await second.locator("summary", { hasText: "Pravilo čuvanja" }).click();
    await expect(second).toContainText("Pri posljednjoj predaji rok čuvanja nije bio određen.");
    await first.locator("summary", { hasText: "Pravilo čuvanja" }).click();
    await expect(first).toContainText("Rok čuvanja iznosi 5 godina.");
    await expect(first).toContainText("Navedeni popis je „Ogledni popis gradiva”, oznaka 8.1.3.");
    expect(asked).toEqual([id(2), id(1)]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await axe(page, info, `rok-cuvanja-${width}-${theme}`);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/arhiva-pravilo-${width}-${theme}.png`, fullPage: true });
  });
