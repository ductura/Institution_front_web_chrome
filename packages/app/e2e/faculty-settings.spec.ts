// NF-7 OA-2, OA-5, OA-9: /ustanova/postavke, /ustanova/postavke/asistent and /moja-prava over a fake institution server
// (page.route). All read only; invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { setTheme, settle } from "./a11y/check";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const RULES = { rules: [{ workType: "essay", versions: [{ versionNo: 1, aiPolicy: "partially_allowed", aiPurposes: ["formatting"], evidenceProfile: "basic", importAllowed: false, origin: "administrator", publishedAt: "2026-10-01T10:00:00.000Z" }] }] };

async function fake(page: Page, role: string, writes: string[], puts: string[] = []) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/faculty-rules", (route) => { if (route.request().method() !== "GET") writes.push(route.request().method()); return route.fulfill({ json: RULES }); });
  await page.route("**/api/v1/institution/origin-thresholds-v2", (route) => route.fulfill({ json: { thresholds: [] } }));
  await page.route("**/api/v1/institution/retention", (route) => route.fulfill({ json: { classes: [{ key: "sessions", label: "retention.sessions", retentionDays: null, mode: "dry-run", candidates: null, lastRunAt: null }] } }));
  await page.route("**/api/v1/institution/assistant-setting", (route) => { if (route.request().method() !== "GET") writes.push(route.request().method()); return route.fulfill({ json: { assistant: false, transcription: false, tools: false, settingVersion: 1, changeable: false } }); });
  await page.route("**/api/v1/institution/thesis-forms", (route) => { if (route.request().method() !== "GET") writes.push(route.request().method()); return route.fulfill({ json: { forms: [{ code: "izjava-mentora", version: 2, title: "Izjava mentora", workTypes: ["bachelor_thesis", "master_thesis"], active: true, publishedAt: "2026-10-02T10:00:00.000Z" }] } }); });
  let rhythmOff = false;
  await page.route("**/api/v1/institution/admin/input-rhythm", (route) => {
    if (route.request().method() === "PUT") {
      puts.push(route.request().postData() ?? "");
      rhythmOff = true;
      return route.fulfill({ json: { unitId: "alfa-test", enabled: false } });
    }
    const never = { changedByName: null, changedAt: null };
    return route.fulfill({ json: { units: [
      { unitId: "alfa-test", name: "Fakultet Alfa (test)", enabled: !rhythmOff, ...(rhythmOff ? { changedByName: "Ana Ogledna", changedAt: "2026-12-24T10:00:00.000Z" } : never) },
      { unitId: "beta-test", name: "Fakultet Beta (test)", enabled: true, ...never },
      { unitId: null, name: null, enabled: true, ...never },
    ] } });
  });
  let consent = true;
  await page.route("**/api/v1/institution/thesis-settings", async (route) => {
    if (route.request().method() === "PUT") {
      puts.push(route.request().postData() ?? "");
      consent = (JSON.parse(route.request().postData() ?? "{}") as { mentorConsentRequired: boolean }).mentorConsentRequired;
      return route.fulfill({ json: { mentorConsentRequired: consent, changedAt: "2026-11-30T10:00:00.000Z" } });
    }
    if (route.request().method() !== "GET") writes.push(route.request().method());
    return route.fulfill({ json: { mentorConsentRequired: consent, changedAt: "2026-10-03T10:00:00.000Z" } });
  });
}
const axe = async (page: Page) => {
  // A page or a dialog still fading in would be measured in colours that nobody is left with.
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
};

for (const width of [390, 1280]) for (const theme of ["light", "dark"] as const) {
  test(`administrator: postavke fakulteta i asistent, samo čitanje, ${width} px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: string[] = [];
    await fake(page, "institution_admin", writes);
    await page.goto("/aplikacija/ustanova/postavke-fakulteta");
    // The theme is switched on the finished page: a colour still on its way would be measured as neither theme's.
    await expect(page.getByRole("region", { name: "Fakultet Alfa (test)" })).toBeVisible();
    await setTheme(page, theme);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Postavke fakulteta");
    await expect(page.getByText("Rok još nije određen (čeka odluku)")).toBeVisible();
    await expect(page.getByText("Na snazi je 1 od 1 obrazaca.")).toBeVisible();
    await expect(page.getByText("Izjava mentora (izjava-mentora)", { exact: false })).toBeVisible();
    await expect(page.getByText("Suglasnost mentora potrebna je za predaju rada.")).toBeVisible();
    // WEB-DATUM-TOCKA: the date already ends with a dot, so the line has one dot after the year.
    await expect(page.getByText(/Zadnja promjena: 03\.10\.2026\./).first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\d{4}\.\./);
    await axe(page);
    await page.getByRole("link", { name: "Asistent na fakultetu" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Asistent na fakultetu");
    await expect(page.getByText("Asistent je isključen")).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(7);
    await expect(page.locator("main input, main select, main textarea")).toHaveCount(0);
    await axe(page);
    expect(writes).toEqual([]);
  });
}

for (const width of [390, 1280]) for (const theme of ["light", "dark"] as const) {
  test(`administrator: promjena suglasnosti mentora traži potvrdu i kaže ishod, ${width} px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes: string[] = [];
    const puts: string[] = [];
    await fake(page, "institution_admin", writes, puts);
    await page.goto("/aplikacija/ustanova/postavke-fakulteta");
    await expect(page.getByRole("region", { name: "Fakultet Alfa (test)" })).toBeVisible();
    await setTheme(page, theme);
    await page.getByRole("button", { name: "Promijeni postavku" }).click();
    await expect(page.getByRole("dialog", { name: "Promjena postavke završnih radova" })).toBeVisible();
    await axe(page);
    await page.getByRole("button", { name: "Odustani" }).click();
    expect(puts).toEqual([]);
    await page.getByRole("button", { name: "Promijeni postavku" }).click();
    await page.getByRole("button", { name: "Ne zahtijevaj suglasnost" }).click();
    await expect(page.getByText(/Promjena je spremljena na poslužitelju: suglasnost mentora više nije uvjet/)).toBeVisible();
    await expect(page.getByText("Suglasnost mentora nije uvjet za predaju rada.")).toBeVisible();
    expect(puts.map((b) => JSON.parse(b))).toEqual([{ mentorConsentRequired: false }]);
    expect(writes).toEqual([]);
    await axe(page);
  });
}

for (const width of [390, 1280]) for (const theme of ["light", "dark"] as const) {
  test(`administrator: ritam tipkanja isključuje se za jedan fakultet, uz potvrdu, ${width} px, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const puts: string[] = [];
    await fake(page, "institution_admin", [], puts);
    await page.goto("/aplikacija/ustanova/postavke-fakulteta");
    await expect(page.getByRole("region", { name: "Fakultet Alfa (test)" })).toBeVisible();
    await setTheme(page, theme);
    // One look for every heading of the page, in each theme.
    expect(new Set(await page.locator("main h2").evaluateAll((all) => all.map((h2) => { const c = getComputedStyle(h2); return `${c.fontFamily} ${c.fontSize} ${c.fontWeight}`; }))).size).toBe(1);
    const alfa = page.getByRole("region", { name: "Fakultet Alfa (test)" });
    await alfa.getByRole("button", { name: "Isključi bilježenje ritma: Fakultet Alfa (test)" }).click();
    await expect(page.getByRole("dialog", { name: "Ritam tipkanja: Fakultet Alfa (test)" })).toBeVisible();
    await axe(page);
    expect(puts).toEqual([]);
    await page.getByRole("button", { name: "Isključi bilježenje", exact: true }).click();
    await expect(page.getByText(/Fakultet Alfa \(test\): ritam tipkanja više se ne bilježi/)).toBeVisible();
    await expect(alfa).toContainText("Ne bilježi se.");
    await expect(page.getByRole("region", { name: "Fakultet Beta (test)" })).toContainText("Bilježi se, osim ako ga nastavnik isključi.");
    expect(puts.map((b) => JSON.parse(b))).toEqual([{ unitId: "alfa-test", enabled: false }]);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await axe(page);
  });
}

test("student: „Moja prava” je statična uputa; nastavnik ne otvara postavke fakulteta", async ({ page }) => {
  const writes: string[] = [];
  await fake(page, "student", writes);
  await page.goto("/aplikacija/moja-prava");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moja prava");
  await expect(page.getByText("Ova uputa čeka pravni pregled.")).toBeVisible();
  await axe(page);
  await page.goto("/aplikacija/ustanova/postavke-fakulteta");
  await expect(page).not.toHaveURL(/ustanova\/postavke/);
});
