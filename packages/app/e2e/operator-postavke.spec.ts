// MI-POSTAVKE over a fake institution server (page.route); invented data only (the contract's vectors).
// The settings in one place: the own ones, the security key, the network and security level (ARH-S5: only the
// application administrator writes it), the network keys of the institution's level and the IP rules (manage_ip_rules, no route yet: the page says they are set on the server).
import AxeBuilder from "@axe-core/playwright";
import { settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

import vectors from "../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { me } from "./fixtures/me";

type Vector = { route: string; name: string; response: { status: number; body?: unknown } };
const body = (route: string, name: string) => (vectors as Vector[]).find((v) => v.route === route && v.name === name)!.response.body;
const ME_OF = (roles: string[]) => (me({ roles, displayName: "Operater A", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const ME = ME_OF(["network_engineer"]);

/** The contract's catalogue; `institution` says whether the idle limit is also a key of the institution's level (ARH-S5). */
function catalogue(institution: boolean) {
  const answer = structuredClone(body("settings.catalogue.get", "catalogue")) as { keys: { key: string; levels: string[] }[] };
  answer.keys.find((k) => k.key === "network.session_idle_minutes")!.levels = [...(institution ? ["institution"] : []), "network_security"];
  return answer;
}
const INSTITUTION = {
  level: "institution", course: null, values: [],
  inherited: [{ key: "network.session_idle_minutes", value: 60, source: "network_security", bound: { min: 30, max: 90 } }],
};

/** Everyone but the application administrator gets the contract's 403 for their standing. */
async function settingsServer(page: Page, network: { status: number; json: unknown } = { status: 200, json: body("settings.values.get", "network-security-bounded") }, { appAdmin = false, institution = false } = {}) {
  const puts: unknown[] = [];
  await page.route("**/api/v1/app-admin", (route) => appAdmin
    ? route.fulfill({ json: body("app-admin.me.get", "granted") })
    : route.fulfill({ status: 403, json: body("app-admin.me.get", "forbidden") }));
  await page.route("**/api/v1/settings/**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "PUT") {
      puts.push(route.request().postDataJSON());
      return route.fulfill({ json: body("settings.values.put", "saved") });
    }
    if (url.pathname.endsWith("/catalogue")) return route.fulfill({ json: catalogue(institution) });
    if (url.searchParams.get("level") === "institution") return route.fulfill({ json: INSTITUTION });
    if (url.searchParams.get("level") === "personal") return route.fulfill({ json: body("settings.values.get", "personal") });
    return route.fulfill({ status: network.status, json: network.json });
  });
  return puts;
}
const serious = async (page: Page) => {
  // The rows fade in; the contrast is measured once they stand.
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical");
};

test.describe("MI-POSTAVKE: Postavke mrežnog inženjera", () => {
  test("shows the levels, the key and the IP rules, and saves a network value only after the server's answer", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
    const puts = await settingsServer(page, undefined, { appAdmin: true });
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Postavke");
    for (const title of ["Vaše postavke", "Mreža i sigurnost", "Sigurnosni ključ", "IP pravila"]) await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByText("U sučelju se zasad ne prikazuje i ne mijenja.")).toBeVisible();
    const idle = page.getByLabel("Istek neaktivne sesije (minute)");
    await expect(idle).toHaveValue("60");
    await idle.fill("500");
    await page.locator('[data-setting="network.session_idle_minutes"]').getByRole("button", { name: "Spremi" }).click();
    await expect(page.getByText("Vrijednost mora biti od 30 do 90.")).toBeVisible();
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
    await expect(page.getByLabel("Podsjetnik prije roka")).toBeVisible();
  });

  test("the faculty's administrator opens it too; the network level is the server's to refuse (DOPUNA 10. 12.)", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME_OF(["institution_admin"]) }));
    await settingsServer(page, { status: 404, json: body("settings.values.get", "other-course") });
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Postavke");
    await expect(page.getByText("Ove postavke vaš račun ne može vidjeti.")).toBeVisible();
    await expect(page.getByLabel("Podsjetnik prije roka")).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });

  test("ARH-S5: the network engineer reads the network level and has nothing to change on it", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME }));
    await settingsServer(page);
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByText("Mijenja ih samo administrator aplikacije.")).toBeVisible();
    await expect(page.getByLabel("Istek neaktivne sesije (minute)")).toHaveValue("60");
    await expect(page.getByLabel("Istek neaktivne sesije (minute)")).not.toBeEditable();
    await expect(page.locator('[data-setting^="network."]').getByRole("button")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Mreža na razini ustanove" })).toHaveCount(0);
    expect(await serious(page)).toEqual([]);
  });

  test("ARH-S5: the institution's administrator writes at the institution's level, within the network level's bound", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME_OF(["institution_admin"]) }));
    const puts = await settingsServer(page, undefined, { institution: true });
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByRole("heading", { name: "Mreža na razini ustanove" })).toBeVisible();
    const own = page.locator('[data-setting="network.session_idle_minutes"]').first();
    await expect(page.locator('[data-setting^="network."]').getByRole("button", { name: "Spremi" })).toHaveCount(0);
    await own.getByRole("textbox").fill("100");
    await expect(page.locator('[data-setting^="network."]').getByRole("button", { name: "Spremi" })).toHaveCount(1);
    await own.getByRole("button", { name: "Spremi" }).click();
    await expect(page.getByText("Vrijednost mora biti od 30 do 90.")).toBeVisible();
    expect(puts).toEqual([]);
    await own.getByRole("textbox").fill("45");
    await own.getByRole("button", { name: "Spremi" }).click();
    await expect(page.getByText("Spremljeno na poslužitelju.")).toBeVisible();
    expect(puts).toEqual([{ level: "institution", course: null, key: "network.session_idle_minutes", value: 45, locked: false, min: null, max: null }]);
    expect(await serious(page)).toEqual([]);
  });

  test("ARH-S5: with no network key allowed at the institution's level, the page says so and offers none", async ({ page }) => {
    await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME_OF(["institution_admin"]) }));
    await settingsServer(page);
    await page.goto("/aplikacija/operater/postavke");
    await expect(page.getByText("Ustanova zasad ne može imati vlastite mrežne postavke.")).toBeVisible();
    await expect(page.locator('[data-setting^="network."]').getByRole("button")).toHaveCount(0);
    expect(await serious(page)).toEqual([]);
  });
});
