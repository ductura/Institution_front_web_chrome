// MI-ALATI-WEB over a fake institution server (page.route); invented data only.
// The tools page opens for the network engineer and the faculty's administrator (Daniel 10. 12.), and for
// nobody else. OP-EKRAN-ALATI: one section of flat rows per tool with its confirmation and its own trail; a server without the
// routes (404) is said so.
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
  test(`MI-ALATI-WEB: ${roles[0]} is told when the server does not offer the tools`, async ({ page }) => {
    const seen = await fakeServer(page, roles);
    await page.goto("/aplikacija/operater/alati");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alati za dijagnostiku i popravak");
    await expect(page.getByText(NOT_OFFERED)).toBeVisible();
    expect(seen.filter((call) => /network-tools/.test(call))).toEqual(["GET /api/v1/network-tools"]);
    expect(await serious(page)).toEqual([]);
  });
}

const ACTOR = "0b6d6f1e-3c1a-4f7e-9a51-2f4a7d3c9e10";
const run = (runId: string, tool: string, resultCount: number) => ({ runId, tool, actorId: ACTOR, startedAt: "2026-12-10T08:15:00.000Z", finishedAt: "2026-12-10T08:15:02.000Z", outcome: "completed", resultCount });
const OLD = run("9a8b7c6d-1e2f-4a3b-8c4d-5e6f7a8b9c0d", "cache_clear", 2);
const NEW = run("3f2b9c1e-0a4d-4e7b-9c55-1d2e3f4a5b6c", "connection_check", 1);
const CATALOGUE = [
  { tool: "connection_check", kind: "diagnostic", available: true, allowed: true },
  { tool: "cache_clear", kind: "repair", available: true, allowed: true },
  { tool: "stuck_job_restart", kind: "repair", available: false, allowed: true },
];

for (const width of [1440, 1250, 1050, 400]) {
  test(`OP-EKRAN-ALATI: a section per tool, a confirmed run and the tool's trail at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await fakeServer(page, ["network_engineer"]);
    let runs = [OLD];
    const sent: unknown[] = [];
    await page.route("**/api/v1/network-tools", (route) => route.fulfill({ json: { tools: CATALOGUE, runs, truncated: false } }));
    await page.route("**/api/v1/network-tools/connection_check/runs", (route) => {
      sent.push(route.request().postDataJSON());
      runs = [NEW, OLD];
      const checks = [{ component: "main_database", state: "ok" }, { component: "logs_database", state: "unreachable" }, { component: "legal_database", state: "not_configured" }];
      return route.fulfill({ json: { run: NEW, result: { tool: "connection_check", checks, latencyMs: 412 } } });
    });
    await page.goto("/aplikacija/operater/alati");
    const card = page.getByRole("region", { name: "Provjera veze", exact: true });
    await expect(card.getByText("Ovaj alat još nije pokrenut.")).toBeVisible();
    await card.getByRole("button", { name: "Provjeri vezu" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(sent).toEqual([]);
    expect(await serious(page)).toEqual([]);
    await dialog.getByRole("button", { name: "Provjeri vezu" }).click();
    await expect(dialog).toBeHidden();
    expect(sent).toEqual([{ confirm: true }]);
    await expect(card.getByRole("list", { name: /^Pokretanja alata/ }).getByRole("listitem")).toHaveCount(1);
    await expect(card.getByText("Zadnji rezultat")).toBeVisible();
    await expect(card.getByText("Zadnje pokretanje")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Čišćenje predmemorije", exact: true }).getByRole("list", { name: /^Pokretanja alata/ }).getByRole("listitem")).toHaveCount(1);
    // The page itself does not scroll sideways; a long value breaks inside its row.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await serious(page)).toEqual([]);
    await page.screenshot({ path: info.outputPath(`alati-${width}.png`), fullPage: true });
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
