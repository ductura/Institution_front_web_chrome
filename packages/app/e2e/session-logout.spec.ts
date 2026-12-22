// Regression of the real shell dialog with a synthetic API: a confirmed
// local sign-out must not remain on "Odjava…" if the native provider request
// stalls. The explicit public destination also works without the edge host.
import { expect, test, type Page } from "./fixtures/test";
import { openAccountMenu } from "./rail-izbornik";
import { me } from "./fixtures/me";

const LOGOUT = "/api/v1/auth/logout";
const PUBLIC_HOME = "/aplikacija/naslovnica";
const roles = [
  ["student", "/student/moji-zadaci"],
  ["teacher", "/nastavnik/moji-kolegiji"],
  ["institution_admin", "/ustanova/pregled"],
  ["network_engineer", "/operater/stanje-sustava"],
] as const;

async function signedIn(page: Page, role: string) {
  await page.addInitScript(() => {
    const submit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () {
      const dialog = document.querySelector("dialog[open]");
      sessionStorage.setItem("logout-confirmed-test", JSON.stringify({
        title: dialog?.querySelector("h2")?.textContent,
        status: dialog?.querySelector('[role="status"]')?.textContent,
        buttons: dialog?.querySelectorAll("button").length,
      }));
      submit.call(this);
    };
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({
    roles: [role], displayName: "Osoba za test", institution: { displayName: "Ogledna ustanova" },
  }) }));
  await page.route("**/api/v1/app-state", (route) => route.fulfill({ json: { state: "running", message: null, changedAt: null } }));
  for (const path of ["health", "ready", "infrastructure/metrics**", "ops/sessions/live**", "ops/events**"]) {
    await page.route(`**/api/v1/${path}`, (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  }
  const login = { count: 0 };
  await page.route("**/api/v1/auth/login**", (route) => {
    login.count += 1;
    return route.fulfill({ contentType: "text/html", body: "Unexpected sign-in" });
  });
  return login;
}

async function ask(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("button", { name: "Odjava", exact: true }).click();
  return page.getByRole("dialog", { name: "Odjava", exact: true });
}

async function expectConfirmed(page: Page) {
  // The actual dialog state at the instant before native navigation: queued
  // React updates alone can leave "Odjava…" visible while that request waits.
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("logout-confirmed-test") ?? "null")))
    .toEqual({ title: "Odjavljeni ste iz Ducture", status: "Dovršavamo odjavu iz sustava AAI@EduHr.", buttons: 0 });
}

async function expectPublicExit(page: Page) {
  // The fallback cancels the deliberately stalled native POST. Firefox can
  // reject a navigation waiter for that cancellation after the new page wins.
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 12_000 }).toBe(PUBLIC_HOME);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Odjava iz AAI@EduHr nije dovršena", { exact: true })).toBeVisible();
}

for (const [role, home] of roles) {
  test(`${role}: confirmed logout leaves a stalled provider request for the public home`, async ({ page }) => {
    const login = await signedIn(page, role);
    const sent: string[] = [];
    await page.route(`**${LOGOUT}`, (route) => {
      sent.push(route.request().resourceType());
      // The first request confirms the local logout. The native follow-up
      // never answers, as with a lost network/provider response.
      if (!route.request().isNavigationRequest()) return route.fulfill({ status: 303, headers: { location: "/" } });
    });
    await page.goto(`/aplikacija${home}`);
    await (await ask(page)).getByRole("button", { name: "Odjavi se", exact: true }).click();
    await expectPublicExit(page);
    await expectConfirmed(page);
    expect(sent).toEqual(["fetch", "document"]);
    expect(login.count).toBe(0);
  });
}

test("an unconfirmed logout releases the dialog for retry and never announces a completed logout", async ({ page }) => {
  await signedIn(page, "student");
  await page.route(`**${LOGOUT}`, () => {});
  await page.goto("/aplikacija/student/moji-zadaci");
  const dialog = await ask(page);
  await dialog.getByRole("button", { name: "Odjavi se", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Odjava nije uspjela. Pokušajte ponovno.", { timeout: 12_000 });
  await expect(dialog.getByRole("button", { name: "Odjavi se", exact: true })).toBeEnabled();
  await expect(page.getByText("Odjavljeni ste iz Ducture", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/\/aplikacija\/student\/moji-zadaci$/);
});

test("logout of all sessions confirms first and uses the same bounded native exit", async ({ page }) => {
  await signedIn(page, "student");
  const sent: string[] = [];
  await page.route(`**${LOGOUT}-all`, (route) => {
    sent.push("all");
    return route.fulfill({ status: 303, headers: { location: "/" } });
  });
  await page.route(`**${LOGOUT}`, (route) => { sent.push(route.request().resourceType()); });
  await page.goto("/aplikacija/student/moji-zadaci");
  await (await ask(page)).getByRole("button", { name: "Odjavi sve sesije", exact: true }).click();
  await expectPublicExit(page);
  await expectConfirmed(page);
  expect(sent).toEqual(["all", "document"]);
});
