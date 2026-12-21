// NF-O-POTROSNJA-WEB: /operater/potrosnja over a fake server (page.route), signed in as the fake AAI@EduHr network
// engineer. The main flow: typing institutions shows a table by institution and month, with a warning at 80 % of the
// seats; a refusal is shown plainly. Invented numbers only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const usage = (month: string, student: number) => ({
  month, asOf: "2026-12-13T08:00:00.000Z",
  seats: [["student", student, 100], ["teacher", 2, 20], ["network_engineer", 1, 5], ["institution_admin", 1, 5]].map(([role, occupied, allowed]) => ({ role, occupied, allowed })),
  assistant: { providers: [{ providerId: "izmisljeni", requests: 12, estimatedCostMicroEur: 2_500_000 }], refusedRequests: 0 },
  storage: { serverDatabaseBytes: 5_242_880, objectBytes: null, objectSource: "not_available" },
});
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

test("the operator sees a table by institution and month with a warning at 80 % of the seats, and no axe findings", async ({ page }) => {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME("network_engineer") }));
  await page.route("**/api/v1/ops/institutions/*/usage*", (route) => {
    const url = new URL(route.request().url());
    const slug = url.pathname.split("/")[5];
    if (slug === "tudja-ustanova") return route.fulfill({ status: 403, json: { error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 } });
    return route.fulfill({ json: usage(url.searchParams.get("month")!, slug === "fakultet-a" ? 85 : 10) });
  });
  await page.goto("/aplikacija/operater/potrosnja");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Potrošnja po ustanovi");
  await expect(page.getByText("Odaberite ustanove")).toBeVisible();
  await page.getByLabel("Oznake ustanova").fill("fakultet-a fakultet-b tudja-ustanova");
  await page.getByRole("button", { name: "Prikaži potrošnju" }).click();
  await expect(page.getByRole("table", { name: "Tablica potrošnje po ustanovi i mjesecu" })).toBeVisible();
  await expect(page.getByRole("alert").getByText("Blizu ograničenja mjesta (studenti: 85 od 100)").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Nemate pristup" }).first()).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test("a wrong institution mark is refused before any read", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME("network_engineer") }));
  await page.route("**/api/v1/ops/institutions/**", (route) => { reads += 1; return route.fulfill({ json: {} }); });
  await page.goto("/aplikacija/operater/potrosnja");
  await page.getByLabel("Oznake ustanova").fill("Fakultet A");
  await page.getByRole("button", { name: "Prikaži potrošnju" }).click();
  await expect(page.getByText("Provjerite: Fakultet, A")).toBeVisible();
  expect(reads).toBe(0);
});
