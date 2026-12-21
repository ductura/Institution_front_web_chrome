// OPER-PREKIDAC over a fake institution server (page.route); invented data only (the contract's vectors).
// The switch of the whole application opens for the operator alone; a stop needs a reason and the confirmation
// in a dialog, and the stopped app shows the entry screen with the operator's message to everyone.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

// The platform operator is no role of the institution: the session carries it as a field of its own (SRV #1865).
const ME = (accounts: string[]) => me({
  roles: accounts.filter((account) => account !== "operator"),
  ...(accounts.includes("operator") ? { operator: true } : {}),
  displayName: "Račun A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" },
});
const SHELL = ["/api/v1/notifications", "/api/v1/notifications/questionnaires", "/api/v1/notifications/mentorship-opened", "/api/v1/notifications/muted-kinds", "/api/v1/profile/interface-locale"];
const ACTOR = "0a000000-0000-4000-8000-000000000071";
const INSTITUTION = "0a000000-0000-4000-8000-000000000001";
const RUNNING = { current: { state: "running", message: null, changedAt: null }, changes: [] };
const CHANGE = { changeId: 2, state: "stopped", message: "Nadogradnja sustava, vraćamo se u 18:00.", reason: "Planirana nadogradnja baze.", changedAt: "2026-12-10T16:30:00.000Z", actorId: ACTOR, actorInstitutionId: INSTITUTION };
const STOPPED = { current: { state: "stopped", message: CHANGE.message, changedAt: CHANGE.changedAt }, changes: [CHANGE] };

/** The session of `roles` and the switch; every PUT body is recorded. After a confirmed stop the switch reads stopped. */
async function fakeServer(page: Page, roles: string[]) {
  const puts: unknown[] = [];
  let stopped = false;
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME(roles) });
    if (url.pathname.endsWith("/api/v1/ops/app-state")) {
      if (route.request().method() === "PUT") {
        puts.push(route.request().postDataJSON());
        stopped = true;
        return route.fulfill({ json: { change: CHANGE } });
      }
      return route.fulfill({ json: stopped ? STOPPED : RUNNING });
    }
    if (SHELL.some((path) => url.pathname.endsWith(path))) return route.fulfill({ status: 404, json: { error: "not_found" } });
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return puts;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("OPER-PREKIDAC: the operator stops the app with a reason and the confirmation; the log shows the change", async ({ page }) => {
  const puts = await fakeServer(page, ["operator"]);
  await page.goto("/aplikacija/operater/prekidac-aplikacije");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Prekidač aplikacije");
  await expect(page.locator('[data-e2="app-switch-state"]')).toHaveAttribute("data-state", "running");
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Zaustavi aplikaciju" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Zaustaviti aplikaciju na svim fakultetima?");
  // No reason, nothing sent.
  await dialog.getByRole("button", { name: "Zaustavi aplikaciju" }).click();
  await expect(dialog).toContainText("Upišite razlog promjene.");
  expect(puts).toEqual([]);
  await dialog.getByLabel("Razlog (obavezno)").fill("Planirana nadogradnja baze.");
  await dialog.getByLabel("Poruka na ulaznom ekranu (nije obavezno)").fill("Nadogradnja sustava, vraćamo se u 18:00.");
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Zaustavi aplikaciju" }).click();
  await expect(page.getByText("Aplikacija je zaustavljena.")).toBeVisible();
  expect(puts).toEqual([{ state: "stopped", reason: "Planirana nadogradnja baze.", message: "Nadogradnja sustava, vraćamo se u 18:00." }]);
  await expect(page.locator('[data-e2="app-switch-state"]')).toHaveAttribute("data-state", "stopped");
  await expect(page.getByRole("table")).toContainText("Planirana nadogradnja baze.");
});

test("OPER-PREKIDAC: the network engineer, the faculty's administrator, a teacher and a student are refused the switch", async ({ page }) => {
  for (const roles of [["network_engineer"], ["institution_admin"], ["teacher"], ["student"]]) {
    await page.unrouteAll();
    const puts = await fakeServer(page, roles);
    await page.goto("/aplikacija/operater/prekidac-aplikacije");
    await expect(page).toHaveURL(/\/aplikacija\/nema-ovlasti\?kind=denied$/);
    expect(puts).toEqual([]);
  }
});

test("OPER-PREKIDAC: the operator reaches the switch from the system state", async ({ page }) => {
  await fakeServer(page, ["operator"]);
  await page.goto("/aplikacija/operater/stanje-sustava");
  await expect(page.getByRole("link", { name: "Prekidač aplikacije" })).toHaveAttribute("href", "/aplikacija/operater/prekidac-aplikacije");
});

test("OPER-PREKIDAC: a stopped app shows the entry screen with the operator's message and not the page", async ({ page }) => {
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/app-state")) return route.fulfill({ json: { state: "stopped", message: CHANGE.message, changedAt: CHANGE.changedAt } });
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  await page.goto("/aplikacija/prijava");
  await expect(page.getByText("Ductura je trenutačno zaustavljena")).toBeVisible();
  await expect(page.getByText(CHANGE.message)).toBeVisible();
  await expect(page.getByText("Planirana nadogradnja baze.")).toHaveCount(0);
});

test("OPER-PREKIDAC: while stopped the operator still opens the switch and starts the app again", async ({ page }) => {
  const puts: unknown[] = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/app-state")) return route.fulfill({ json: { state: "stopped", message: CHANGE.message, changedAt: CHANGE.changedAt } });
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME(["operator"]) });
    if (url.pathname.endsWith("/api/v1/ops/app-state")) {
      if (route.request().method() !== "PUT") return route.fulfill({ json: STOPPED });
      puts.push(route.request().postDataJSON());
      return route.fulfill({ json: { change: { ...CHANGE, changeId: 3, state: "running", message: null, reason: "Nadogradnja gotova." } } });
    }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  await page.goto("/aplikacija/operater/prekidac-aplikacije");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Prekidač aplikacije");
  await expect(page.locator("[data-ulaz]")).toHaveCount(0);
  await page.getByRole("button", { name: "Pokreni aplikaciju" }).click();
  await page.getByRole("dialog").getByLabel("Razlog (obavezno)").fill("Nadogradnja gotova.");
  await page.getByRole("dialog").getByRole("button", { name: "Pokreni aplikaciju" }).click();
  await expect(page.getByText("Aplikacija ponovno radi.")).toBeVisible();
  expect(puts).toEqual([{ state: "running", reason: "Nadogradnja gotova." }]);
  // Every other page stays behind the entry screen.
  await page.goto("/aplikacija/operater/stanje-sustava");
  await expect(page.getByText("Ductura je trenutačno zaustavljena")).toBeVisible();
});
