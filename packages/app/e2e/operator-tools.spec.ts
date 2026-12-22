// MI-ALATI-WEB over a fake institution server (page.route); invented data only.
// The tools page opens for the network engineer and the faculty's administrator (Daniel 10. 12.), and for
// nobody else. Until MI-ALATI-SRV's routes are in the contract extract the page sends nothing and says so.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (roles: string[]) => (me({ roles, displayName: "Račun A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];
const NOT_OFFERED = "Poslužitelj još ne nudi alate za dijagnostiku i popravak. Kad ih ponudi, pojavit će se ovdje.";

/** The session of `roles`; every other /api/v1 call is counted, so a page that must send nothing can be checked. */
async function fakeServer(page: Page, roles: string[]) {
  const seen: string[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME(roles) });
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    seen.push(`${route.request().method()} ${url.pathname}`);
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return seen;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

for (const roles of [["network_engineer"], ["institution_admin"]]) {
  test(`MI-ALATI-WEB: ${roles[0]} opens the tools; nothing is sent while the server does not offer them`, async ({ page }) => {
    const seen = await fakeServer(page, roles);
    await page.goto("/aplikacija/operater/alati");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alati za dijagnostiku i popravak");
    await expect(page.getByText(NOT_OFFERED)).toBeVisible();
    expect(seen.filter((call) => /network-tools/.test(call))).toEqual([]);
    expect(await serious(page)).toEqual([]);
  });
}

test("MI-ALATI-WEB: a teacher or a student is refused the tools", async ({ page }) => {
  for (const roles of [["teacher"], ["student"]]) {
    await page.unrouteAll();
    await fakeServer(page, roles);
    await page.goto("/aplikacija/operater/alati");
    await expect(page).toHaveURL(/\/aplikacija\/nema-ovlasti\?kind=denied$/);
  }
});
