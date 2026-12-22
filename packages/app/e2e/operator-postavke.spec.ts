// MI-POSTAVKE over a fake institution server (page.route); invented data only (the contract's vectors).
// The network engineer's settings in one place: their own, the security key, the network and security level
// (change_network_security_settings) and the IP rules (manage_ip_rules, no route yet: shown as not available).
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";

import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { me } from "./fixtures/me";

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };
const body = (route: string, name: string) => (vectors as Vector[]).find((v) => v.route === route && v.name === name)!.response.body;
const ME_OF = (roles: string[]) => (me({ roles, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const ME = ME_OF(["network_engineer"]);

async function settingsServer(page: Page, network: { status: number; json: unknown } = { status: 200, json: body("settings.values.get", "network-security-bounded") }) {
  const puts: unknown[] = [];
  await page.route("**/api/v1/settings/**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "PUT") {
      puts.push(route.request().postDataJSON());
      return route.fulfill({ json: body("settings.values.put", "saved") });
    }
    if (url.pathname.endsWith("/catalogue")) return route.fulfill({ json: body("settings.catalogue.get", "catalogue") });
    if (url.searchParams.get("level") === "personal") return route.fulfill({ json: body("settings.values.get", "personal") });
    return route.fulfill({ status: network.status, json: network.json });
  });
  return puts;
}
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");

test.describe("MI-POSTAVKE: Postavke mrežnog inženjera", () => {
  test("shows the levels, the key and the IP rules, and saves a network value only after the server's answer", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
    const puts = await settingsServer(page);
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Postavke");
    for (const title of ["Vaše postavke", "Mreža i sigurnost", "Sigurnosni ključ", "IP pravila"]) await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByText("Nije dostupno u sučelju")).toBeVisible();
    const idle = page.getByLabel("Istek neaktivne sesije (minute)");
    await expect(idle).toHaveValue("60");
    await idle.fill("500");
    await page.locator('[data-setting="network.session_idle_minutes"]').getByRole("button", { name: "Spremi" }).click();
    await expect(page.getByText("Vrijednost mora biti od 15 do 120.")).toBeVisible();
    expect(puts).toEqual([]);
    await idle.fill("45");
    await page.locator('[data-setting="network.session_idle_minutes"]').getByRole("button", { name: "Spremi" }).click();
    await expect(page.getByText("Spremljeno na poslužitelju.")).toBeVisible();
    expect(puts).toEqual([{ level: "network_security", course: null, key: "network.session_idle_minutes", value: 45, locked: false, min: 30, max: 90 }]);
    expect(await serious(page)).toEqual([]);
  });

  test("a level the server refuses is shown as refused, not as empty", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
    await settingsServer(page, { status: 404, json: body("settings.values.get", "other-course") });
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByText("Ove postavke vaš račun ne može vidjeti.")).toBeVisible();
    await expect(page.getByLabel("Manje pokreta u sučelju")).toBeVisible();
  });

  test("the faculty's administrator opens it too; the network level is the server's to refuse (DOPUNA 10. 12.)", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME_OF(["institution_admin"]) }));
    await settingsServer(page, { status: 404, json: body("settings.values.get", "other-course") });
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Postavke");
    await expect(page.getByText("Ove postavke vaš račun ne može vidjeti.")).toBeVisible();
    await expect(page.getByLabel("Manje pokreta u sučelju")).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });
});
