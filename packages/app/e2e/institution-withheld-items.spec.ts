// R-152: withheld items of a legal hold on /ustanova/cuvanje-podataka over a fake institution server (page.route).
// The record holds the kind, the date and the basis, never the item. Invented data only.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const SHOTS = process.env.SNIMKE ? "../../docs/snimke/R-152" : undefined;
const HOLD = "b1520000-0000-4000-8000-000000000001";
const RELEASED = "b1520000-0000-4000-8000-000000000002";
const PERSON = "d1520000-0000-4000-8000-000000000001";
const hold = (holdId: string, caseReference: string, releasedAt: string | null) => ({
  holdId, subjectType: "work", subjectId: "rad-izm-1", caseReference, placedBy: PERSON, placedAt: "2026-11-20T09:00:00.000Z", releasedBy: releasedAt === null ? null : PERSON, releasedAt,
});
const item = (n: number, itemType: string, basis: string, itemDate: string) => ({ itemId: `e1520000-0000-4000-8000-00000000000${n}`, itemType, basis, itemDate, recordedBy: PERSON, recordedAt: "2026-11-21T09:15:00.000Z" });

async function open(page: Page, items = [item(1, "private_note", "student_privacy", "2026-11-05"), item(2, "other_student_material", "other_person_rights", "2026-11-02")]) {
  const posts: unknown[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["institution_admin"], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }) }));
  await page.route("**/api/v1/institution/retention", (route) => route.fulfill({ json: { classes: [] } }));
  await page.route("**/api/v1/institution/legal-holds", (route) => route.fulfill({ json: { holds: [hold(HOLD, "IZM-2026-001", null), hold(RELEASED, "IZM-2026-002", "2026-11-25T09:00:00.000Z")] } }));
  await page.route("**/api/v1/institution/legal-holds/*/withheld-items", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { items } });
    const body = JSON.parse(route.request().postData() ?? "null");
    posts.push(body);
    items.push(item(3, body.itemType, body.basis, body.itemDate));
    await route.fulfill({ status: 201, json: { itemId: item(3, "", "", "").itemId } });
  });
  await page.goto("/aplikacija/ustanova/cuvanje-podataka");
  await page.getByRole("tab", { name: "Pravna zadržavanja" }).click();
  return posts;
}

test("an item is recorded with the keyboard and stays in the list", async ({ page }) => {
  const posts = await open(page);
  const section = page.getByRole("region", { name: "Uskraćene stavke" });
  await section.getByLabel("Zadržavanje").selectOption(HOLD);
  const rows = section.getByRole("list", { name: "Popis uskraćenih stavki" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Privatna bilješka");
  await expect(rows.first()).toContainText("Datum stavke: 5. 11. 2026.");
  await expect(rows.first()).toContainText("Temelj: Privatnost studenta");
  await expect(section.getByText(PERSON)).toHaveCount(0);
  await section.getByLabel("Vrsta stavke").selectOption("adjustment_reason");
  await section.getByLabel("Datum stavke").fill("3. 11. 2026.");
  await section.getByLabel("Temelj uskrate").selectOption("professional_secrecy");
  await section.getByRole("button", { name: "Zabilježi uskratu" }).focus();
  await page.keyboard.press("Enter");
  await expect(section.getByText("Uskrata je zabilježena.")).toBeVisible();
  await expect(rows).toHaveCount(3);
  await expect(rows.last()).toContainText("Razlog prilagodbe");
  expect(posts).toEqual([{ itemType: "adjustment_reason", itemDate: "2026-11-03", basis: "professional_secrecy", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
});

test("a released hold shows its items without the form", async ({ page }) => {
  await open(page);
  const section = page.getByRole("region", { name: "Uskraćene stavke" });
  await section.getByLabel("Zadržavanje").selectOption(RELEASED);
  await expect(section.getByRole("listitem")).toHaveCount(2);
  await expect(section.getByText("nove uskrate uz njega ne mogu zabilježiti")).toBeVisible();
  await expect(section.getByRole("button", { name: "Zabilježi uskratu" })).toHaveCount(0);
});

for (const width of [1440, 820, 390]) for (const theme of ["light", "dark"] as const) {
  test(`fits at ${width} px, ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    await setTheme(page, theme);
    const section = page.getByRole("region", { name: "Uskraćene stavke" });
    await section.getByLabel("Zadržavanje").selectOption(HOLD);
    await expect(section.getByRole("listitem")).toHaveCount(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await axe(page, info, `uskrate-${width}-${theme}`);
    if (SHOTS) await section.screenshot({ path: `${SHOTS}/uskrate-${width}-${theme}.png` });
  });
}
