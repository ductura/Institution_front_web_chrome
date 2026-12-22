// NAZ-ULOGE-ADRESE: on the real `next start`, every old address of one role's page answers a permanent redirect (308)
// to its new address under the basePath, the query carried over; an old address two roles opened is forwarded by the
// host to the asking role's own. Invented ids only.
import { ADDRESS_MOVES } from "../src/host/addresses";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const concrete = (pattern: string) => pattern.replace("[institution]", "izm").replace(/\[(\w+)\]/g, (_, name: string) => `izm-${name.toLowerCase()}`);

for (const move of ADDRESS_MOVES) {
  test(`${move.from} answers 308 to ${move.to}`, async ({ request }) => {
    const answer = await request.get(`/aplikacija${concrete(move.from)}?izm=1`, { maxRedirects: 0 });
    expect(answer.status()).toBe(308);
    expect(answer.headers()["location"]).toBe(`/aplikacija${concrete(move.to)}?izm=1`);
  });
}

test("an old address two roles opened is not redirected by the server", async ({ request }) => {
  for (const old of ["/zadatak/izm-1", "/analiza"]) {
    const answer = await request.get(`/aplikacija${old}`, { maxRedirects: 0 });
    expect(answer.status(), old).toBe(200);
  }
});

async function signedIn(page: Page, roles: readonly string[]) {
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 503, json: { code: "unavailable" } }));
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 200, json: me({ roles, institution: { displayName: "Ogledni fakultet" } }) }));
}

test("the old notice address leads a teacher to the teacher's own, and a student to the student's", async ({ page }) => {
  await signedIn(page, ["teacher"]);
  await page.goto("/aplikacija/zadatak/izm-1");
  await expect(page).toHaveURL("/aplikacija/nastavnik/zadatak/izm-1");
  await page.unrouteAll();
  await signedIn(page, ["student"]);
  await page.goto("/aplikacija/zadatak/izm-1");
  await expect(page).toHaveURL("/aplikacija/student/zadatak/izm-1");
});

test("a role reaching another role's new address is led to its own home", async ({ page }) => {
  await signedIn(page, ["teacher"]);
  await page.goto("/aplikacija/student/moji-kolegiji");
  await expect(page).toHaveURL("/aplikacija/fakultet/izm/nastavnik/moji-kolegiji");
  await page.unrouteAll();
  await signedIn(page, ["student"]);
  await page.goto("/aplikacija/nastavnik/moji-kolegiji/izm-k/popis-studenata");
  await expect(page).toHaveURL("/aplikacija/fakultet/izm/student/moji-zadaci");
});
