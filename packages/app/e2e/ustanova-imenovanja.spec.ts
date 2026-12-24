// ARH-D1: administrators and network engineers on /ustanova/korisnici over a fake institution server (page.route).
// Main flow: the administrator sees who holds an office, appoints a network engineer after searching by name, choosing and confirming, then
// revokes them; a 403 for a missing second factor asks for the code and repeats the confirmed action. axe at each step.
// Invented people only.
import AxeBuilder from "@axe-core/playwright";
import { settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const ADMIN = "a1d10000-0000-4000-8000-000000000001";
const IVO = "a1d10000-0000-4000-8000-000000000002";
const AT = "2026-12-01T10:00:00.000Z";
const ana = { givenName: "Ana", familyName: "Ogledna" };
const ivo = { givenName: "Ivo", familyName: "Primjer" };
const USERS = { users: [{ personId: IVO, name: ivo, roles: ["teacher"], state: "active", lastSignInAt: AT }], page: 1, total: 1 };
const FOUND = { users: [{ personId: IVO, name: ivo, roles: ["teacher"], state: "active", sameName: false, sameNameAndRoles: false }], more: false };

type Fake = { engineer: boolean; confirmed: boolean; writes: string[] };
async function fakeServer(page: Page, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
  await page.route("**/api/v1/institution/teachers", (route) => route.fulfill({ json: { pending: [], confirmed: [] } }));
  await page.route("**/api/v1/mentor-substitutions", (route) => route.fulfill({ json: { substitutions: [] } }));
  await page.route("**/api/v1/institution/users**", (route) => route.fulfill({ json: USERS }));
  await page.route("**/api/v1/institution/users/search**", (route) => route.fulfill({ json: FOUND }));
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: {
    required: false, totp: "active", webauthn: false, confirmed: fake.confirmed, recoveryCodesLeft: 5, locked: false,
  } }));
  await page.route("**/api/v1/auth/totp/verify", (route) => { fake.confirmed = true; return route.fulfill({ status: 204 }); });
  await page.route("**/api/v1/institution/admin/appointments", (route) => route.fulfill({ json: { entries: [
    { personId: ADMIN, name: ana, role: "admin", grantedAt: AT, grantedBy: null },
    ...(fake.engineer ? [{ personId: IVO, name: ivo, role: "network_engineer", grantedAt: AT, grantedBy: { personId: ADMIN, name: ana } }] : []),
  ] } }));
  await page.route("**/api/v1/institution/admin/people/*/*", (route) => {
    const action = new URL(route.request().url()).pathname.split("/").at(-1)!;
    fake.writes.push(action);
    if (!fake.confirmed) return route.fulfill({ status: 403, json: { error: { code: "forbidden", message: "Pristup je odbijen." } } });
    fake.engineer = action === "network-engineer-appointment";
    return route.fulfill({ json: action.endsWith("revocation") ? { revoked: true } : { appointed: true } });
  });
}
// Measured once the entrance has settled: colours caught halfway through a fade are not the screen's contrast.
const serious = async (page: Page) => {
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
};
async function open(page: Page, fake: Fake) {
  await fakeServer(page, fake);
  await page.goto("/aplikacija/ustanova/korisnici");
  await expect(page.getByRole("heading", { level: 2, name: "Administratori i mrežni inženjeri" })).toBeVisible();
}

test("appoint a network engineer after confirmation, then revoke", async ({ page }) => {
  const fake: Fake = { engineer: false, confirmed: true, writes: [] };
  await open(page, fake);
  expect(await serious(page)).toEqual([]);

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Imenuj mrežnog inženjera" }).click();
  await expect(dialog.getByText("Uloga vrijedi samo za vašu ustanovu i možete je kasnije opozvati. Imenovanje se bilježi u revizijskom tragu na vaše ime.")).toBeVisible();
  await dialog.getByRole("button", { name: "Imenuj mrežnog inženjera" }).click();
  await expect(dialog.getByText("Odaberite osobu koju imenujete.")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  expect(fake.writes).toEqual([]);
  await dialog.getByLabel("Pretraži po imenu").fill("ivo");
  await dialog.getByLabel("Osoba").selectOption(IVO);
  await dialog.getByRole("button", { name: "Imenuj mrežnog inženjera" }).click();
  await expect(page.getByText("Imenovanje je provedeno. Ivo Primjer (nastavnik) sada ima ulogu mrežnog inženjera.")).toBeVisible();

  await page.getByRole("button", { name: "Opozovi ulogu mrežnog inženjera: Ivo Primjer" }).click();
  await dialog.getByRole("button", { name: "Opozovi", exact: true }).click();
  await expect(page.getByText("Opoziv je proveden. Ivo Primjer (imenovanje 1. prosinca 2026.) više nema ulogu mrežnog inženjera.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Opozovi ulogu mrežnog inženjera/ })).toHaveCount(0);
  expect(fake.writes).toEqual(["network-engineer-appointment", "network-engineer-revocation"]);
  expect(await serious(page)).toEqual([]);
});

test("a refusal for the second factor asks for the code and then repeats the confirmed action", async ({ page }) => {
  const fake: Fake = { engineer: true, confirmed: true, writes: [] };
  await open(page, fake);
  // The confirmation runs out while the page is open: the entry gate has already let the administrator in.
  fake.confirmed = false;
  await page.getByRole("button", { name: "Opozovi ulogu mrežnog inženjera: Ivo Primjer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Opozovi", exact: true }).click();
  await expect(page.getByText("Za ovu radnju treba potvrda kodom iz aplikacije za dvostruku potvrdu.")).toBeVisible();
  expect(await serious(page)).toEqual([]);

  await page.getByRole("button", { name: "Potvrdi kodom" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Opoziv je proveden. Ivo Primjer (imenovanje 1. prosinca 2026.) više nema ulogu mrežnog inženjera.")).toBeVisible();
  expect(fake.writes).toEqual(["network-engineer-revocation", "network-engineer-revocation"]);
});
