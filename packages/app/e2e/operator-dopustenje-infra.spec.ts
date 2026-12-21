// OPER-INFRA-DODJELA over a fake institution server (page.route); invented data only (contract-shaped ids).
// The platform's operator grants and revokes the permission "infrastruktura", each only after the confirmation
// in a dialog; the list is read again after every answer, so the page shows what the server keeps.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

// The platform operator is no role of the institution: the session carries it as a field of its own (SRV #1865).
const ME = (accounts: string[]) => me({
  roles: accounts.filter((account) => account !== "operator"),
  ...(accounts.includes("operator") ? { operator: true } : {}),
  displayName: "Račun A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" },
});
const OPERATOR = "0a000000-0000-4000-8000-000000000071";
const USER = "0a000000-0000-4000-8000-0000000000e1";
const INSTITUTION = "0a000000-0000-4000-8000-000000000001";
const GRANT = { permissionId: "0a000000-0000-4000-8000-0000000000d1", userId: USER, institutionId: INSTITUTION, grantedAt: "2026-12-10T09:00:00.000Z", inForce: true };
const EVENT = (action: "granted" | "revoked", at: string) => ({ eventId: `0a000000-0000-4000-8000-0000000000${action === "granted" ? "a1" : "a2"}`, action, permissionId: GRANT.permissionId, userId: USER, institutionId: INSTITUTION, operatorId: OPERATOR, at });

/** The session of `roles` and the grants; every POST is recorded with its path. */
async function fakeServer(page: Page, roles: string[]) {
  const posts: { path: string; body: unknown }[] = [];
  let granted = false;
  let revoked = false;
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: ME(roles) });
    if (url.pathname.endsWith("/api/v1/ops/infrastructure-permissions/revocations") && route.request().method() === "POST") {
      posts.push({ path: "revocations", body: route.request().postDataJSON() });
      revoked = true;
      return route.fulfill({ json: { permission: "infrastructure", permissionId: GRANT.permissionId, userId: USER, institutionId: INSTITUTION, revokedAt: "2026-12-10T10:00:00.000Z", changed: true } });
    }
    if (url.pathname.endsWith("/api/v1/ops/infrastructure-permissions")) {
      if (!roles.includes("operator")) return route.fulfill({ status: 403, json: { error: "forbidden", code: "forbidden" } });
      if (route.request().method() === "POST") {
        posts.push({ path: "grants", body: route.request().postDataJSON() });
        granted = true;
        return route.fulfill({ json: { permission: "infrastructure", permissionId: GRANT.permissionId, userId: USER, institutionId: INSTITUTION, grantedAt: GRANT.grantedAt, changed: true } });
      }
      const events = [...(revoked ? [EVENT("revoked", "2026-12-10T10:00:00.000Z")] : []), ...(granted ? [EVENT("granted", GRANT.grantedAt)] : [])];
      return route.fulfill({ json: { permission: "infrastructure", grants: granted && !revoked ? [GRANT] : [], events, truncated: false } });
    }
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return posts;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test("OPER-INFRA-DODJELA: the operator grants and then revokes the permission, each after the confirmation", async ({ page }) => {
  const posts = await fakeServer(page, ["operator"]);
  await page.goto("/aplikacija/operater/dopustenje-infrastruktura");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dopuštenje „infrastruktura”");
  await expect(page.getByText("Dopuštenje još nije dodijeljeno nijednom računu.")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  // A bad id is refused on the page; nothing is sent.
  await page.getByLabel("Interni identifikator računa").fill("nije-identifikator");
  await page.getByRole("button", { name: "Dodijeli dopuštenje" }).click();
  await expect(page.getByText("Upišite interni identifikator računa u obliku")).toBeVisible();
  expect(posts).toEqual([]);
  await page.getByLabel("Interni identifikator računa").fill(USER);
  await page.getByRole("button", { name: "Dodijeli dopuštenje" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Dodijeliti dopuštenje „infrastruktura”?");
  await expect(dialog).toContainText(USER);
  expect(await serious(page)).toEqual([]);
  expect(posts).toEqual([]);
  await dialog.getByRole("button", { name: "Dodijeli dopuštenje" }).click();
  await expect(page.getByText(`Dopuštenje je dodijeljeno računu ${USER}.`)).toBeVisible();
  expect(posts).toEqual([{ path: "grants", body: { userId: USER } }]);
  await expect(page.getByRole("table", { name: /Računi s dopuštenjem/ })).toContainText(USER);
  await page.getByRole("button", { name: "Oduzmi dopuštenje" }).click();
  await expect(dialog).toContainText("Oduzeti dopuštenje „infrastruktura”?");
  await dialog.getByRole("button", { name: "Oduzmi dopuštenje" }).click();
  await expect(page.getByText(`Dopuštenje je oduzeto računu ${USER}.`)).toBeVisible();
  expect(posts).toEqual([{ path: "grants", body: { userId: USER } }, { path: "revocations", body: { userId: USER } }]);
  await expect(page.getByRole("table", { name: /Dodjele i oduzimanja/ })).toContainText("Oduzeto");
});

for (const role of ["institution_admin", "network_engineer"]) {
  test(`OPER-INFRA-DODJELA: the account ${role} does not open the page`, async ({ page }) => {
    const posts = await fakeServer(page, [role]);
    await page.goto("/aplikacija/operater/dopustenje-infrastruktura");
    await expect(page).toHaveURL(/nema-ovlasti/);
    expect(posts).toEqual([]);
  });
}
