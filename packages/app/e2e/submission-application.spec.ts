// R-189: "Pravila uz ovu predaju" names the application that took the submission. A submission from before the record
// says so, and the teacher's answer allows for hidden names. Every person, text and identifier is invented.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.SNIMKE ? "../../docs/snimke/R-189" : undefined;
const BUILD = { apiVersion: "1.537.0", componentsSha256: "3f9a".repeat(16) };
const NONE = { apiVersion: null, componentsSha256: null };
const ADDRESS = {
  student: `/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`,
  teacher: `/aplikacija/nastavnik/rad/${PREDANI_RAD}/predaja`,
} as const;
const HIDDEN = "Nije zabilježeno ili je skriveno dok su imena studenata skrivena.";

async function open(page: Page, role: "student" | "teacher", build: typeof BUILD | typeof NONE) {
  const server = generatedServer("puno");
  let submissionId = "";
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("/submissions/citation-styles")) {
      return route.fulfill({ json: { submissions: [{ submissionId, citationStyle: "apa", printVersion: 2, ...build }] } });
    }
    const result = server.answer(role, req.method(), path, req.postData());
    if (result === "hang") return undefined;
    if (path.endsWith("/submission") && req.method() === "GET") {
      submissionId = (JSON.parse(String((result as { body?: unknown }).body)) as { receipt?: { payload: { submissionId: string } } })
        .receipt?.payload.submissionId ?? submissionId;
    }
    return route.fulfill(result);
  });
  await page.goto(ADDRESS[role]);
  const show = page.getByRole("button", { name: "Prikaži pravila predaje" });
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Sakrij pravila predaje" })).toBeFocused();
}

/** The value beside its label. */
const fact = (page: Page, label: string) => page.locator("dt", { hasText: label }).locator("xpath=following-sibling::dd[1]");

for (const role of ["student", "teacher"] as const) {
  for (const [width, theme] of [[1440, "light"], [1440, "dark"], [820, "light"], [820, "dark"], [390, "light"], [390, "dark"]] as const) {
    test(`${role} reads the application of the submission (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, role, BUILD);
      await setTheme(page, theme);
      await expect(fact(page, "Verzija aplikacije")).toHaveText(BUILD.apiVersion);
      await expect(fact(page, "Otisak popisa komponenti")).toHaveText(role === "student" ? "Zabilježen je." : BUILD.componentsSha256);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `aplikacija-${role}-${width}-${theme}`);
      if (SHOTS) {
        await page.getByText("Ovdje nisu navedena sva pravila kolegija.").scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SHOTS}/${role}-${width}-${theme}.png` });
      }
    });
  }

  test(`${role} is told that an earlier submission has no record of it`, async ({ page }) => {
    await open(page, role, NONE);
    const told = role === "student" ? "Nije zabilježeno." : HIDDEN;
    await expect(fact(page, "Verzija aplikacije")).toHaveText(told);
    await expect(fact(page, "Otisak popisa komponenti")).toHaveText(told);
    await expect(fact(page, "Verzija ispisa")).toHaveText("2");
  });
}
