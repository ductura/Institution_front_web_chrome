// ARH-D4: /ustanova/kolegiji over a fake institution server (page.route). The administrator hands a course over to any
// teacher of the institution after a confirmation that says who loses and who gains access. Invented people and courses only.
import AxeBuilder from "@axe-core/playwright";
import { setTheme, settle } from "./a11y/check";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const COURSE = "a4d40000-0000-4000-8000-000000000001";
const ANA = "a4d40000-0000-4000-8000-000000000002";
const IVO = "a4d40000-0000-4000-8000-000000000003";
const AT = "2026-10-01T08:00:00.000Z";
const ana = { personId: ANA, name: { givenName: "Ana", familyName: "Ogledna" } };
const iva = { personId: "a4d40000-0000-4000-8000-000000000004", name: { givenName: "Iva", familyName: "Zamišljena" } };
const ivo = { personId: IVO, name: { givenName: "Ivo", familyName: "Primjer" } };
type Fake = { holder: typeof ana; confirmed: boolean; status?: number; lists?: number; meanwhile?: typeof ana; posts: unknown[] };

async function open(page: Page, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["institution_admin"], displayName: "Eva Zamišljena", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }) }));
  await page.route("**/api/v1/institution/admin/academic-years", (route) => route.fulfill({ json: { years: ["2026/2027"] } }));
  await page.route("**/api/v1/institution/teachers", (route) => route.fulfill({ json: { pending: [], confirmed: [ana, ivo].map((p) => ({ ...p, confirmedAt: AT, forReview: false })) } }));
  await page.route("**/api/v1/institution/access-list", (route) => {
    fake.lists = (fake.lists ?? 0) + 1;
    return route.fulfill({ json: { entries: [ana, ivo, iva].map((p) => ({ ...p, role: "teacher", grantedAt: AT, grantedBy: null })) } });
  });
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: { required: false, totp: "active", webauthn: false, confirmed: fake.confirmed, recoveryCodesLeft: 5, locked: false } }));
  await page.route("**/api/v1/auth/totp/verify", (route) => { fake.confirmed = true; return route.fulfill({ status: 204 }); });
  await page.route("**/api/v1/institution/admin/courses?**", (route) => route.fulfill({ json: { academicYear: "2026/2027", courses: [
    { courseId: COURSE, name: "Ogledni seminar", students: 3, holder: fake.holder, team: fake.holder === ana ? [ana, ivo] : [ivo], groups: [] },
  ] } }));
  await page.route(`**/api/v1/institution/admin/courses/${COURSE}/handover`, (route) => {
    fake.posts.push(route.request().postDataJSON());
    if (fake.meanwhile !== undefined) {
      fake.holder = fake.meanwhile;
      return route.fulfill({ status: 409, json: { error: { code: "conflict", message: "Nositelj se promijenio." } } });
    }
    const status = fake.confirmed ? fake.status ?? 200 : 403;
    if (status !== 200) return route.fulfill({ status, json: { error: { code: "refused", message: "Odbijeno." } } });
    fake.holder = ivo;
    return route.fulfill({ json: { courseId: COURSE, holderId: IVO, handedOver: true } });
  });
  await page.goto("/aplikacija/ustanova/kolegiji");
  await page.getByRole("button", { name: "Tim i grupe, Ogledni seminar", exact: true }).click();
  // Daniel 21. 12.: the form opens on request, and the recorded list of teachers is read only then.
  await expect(page.getByLabel("Novi nositelj")).toHaveCount(0);
  expect(fake.lists ?? 0).toBe(0);
  await page.getByRole("button", { name: "Odaberi nositelja, Ogledni seminar", exact: true }).click();
  // Iva is outside the team of the course.
  await expect(page.getByLabel("Novi nositelj").locator("option", { hasText: "Iva Zamišljena" })).toHaveCount(1);
  expect(fake.lists).toBe(1);
}
const tool = (page: Page) => page.getByRole("region", { name: "Prijenos nositeljstva: Ogledni seminar" });
async function ask(page: Page) {
  await tool(page).getByLabel("Novi nositelj").selectOption(IVO);
  await tool(page).getByRole("button", { name: "Prenesi nositeljstvo" }).click();
}
const confirm = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Prenesi nositeljstvo" }).click();
// Measured once the entrance has settled: colours caught halfway through a fade are not the screen's contrast.
const serious = async (page: Page) => {
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
};

for (const theme of ["light", "dark"] as const) {
  test(`the confirmation says whose membership ends, then the course has a new holder (${theme})`, async ({ page }) => {
    const fake: Fake = { holder: ana, confirmed: true, posts: [] };
    await page.setViewportSize({ width: theme === "light" ? 1280 : 390, height: 900 });
    await open(page, fake);
    await setTheme(page, theme);
    expect(await serious(page)).toEqual([]);
    await ask(page);
    const dialog = page.getByRole("dialog");
    const effects = dialog.getByRole("listitem");
    await expect(effects).toHaveText([
      "Ana Ogledna Odmah gubi pristup kolegiju, grupama i radovima. Mentorstva ostaju.",
      "Ivo Primjer Odmah vidi radove kolegija, i one već započete.",
    ]);
    await expect(dialog.getByText("Oba nastavnika i studenti dobit će obavijest. Prijenos se bilježi u revizijskom tragu na vaše ime.")).toBeVisible();
    // On a phone the main action stands above the way back; on a desktop the two share a line, the way back first.
    const [main, back] = await Promise.all(["Prenesi nositeljstvo", "Odustani"].map((name) => dialog.getByRole("button", { name }).boundingBox()));
    if (theme === "dark") expect(main!.y + main!.height).toBeLessThanOrEqual(back!.y);
    else expect(back!.x + back!.width).toBeLessThanOrEqual(main!.x);
    await expect(dialog.getByRole("button", { name: "Odustani" })).toBeFocused();
    expect(fake.posts).toEqual([]);
    expect(await serious(page)).toEqual([]);
    await confirm(page);
    await expect(page.getByText("Prijenos je proveden. Ivo Primjer sada je nositelj kolegija Ogledni seminar.")).toBeVisible();
    await expect(page.getByText("Nositelj: Ivo Primjer")).toBeVisible();
    expect(fake.posts).toEqual([{ holderId: IVO, expectedHolderId: ANA }]);
    expect(await serious(page)).toEqual([]);
  });
}

test("a refusal for the second factor asks for the code and then repeats the confirmed handover", async ({ page }) => {
  const fake: Fake = { holder: ana, confirmed: true, posts: [] };
  await open(page, fake);
  // The confirmation runs out while the page is open: the entry gate has already let the administrator in.
  fake.confirmed = false;
  await ask(page);
  await confirm(page);
  await expect(tool(page).getByRole("alert")).toHaveText("Za prijenos treba potvrda kodom iz aplikacije za dvostruku potvrdu.");
  expect(await serious(page)).toEqual([]);
  await tool(page).getByRole("button", { name: "Potvrdi kodom" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Nositelj: Ivo Primjer")).toBeVisible();
  expect(fake.posts).toEqual([{ holderId: IVO, expectedHolderId: ANA }, { holderId: IVO, expectedHolderId: ANA }]);
});

for (const [status, text] of [
  [403, "Pristup je odbijen. Nositeljstvo može prenijeti samo potvrđeni administrator ustanove."],
  [404, "Prijenos nije proveden. Kolegij ne postoji ili ne pripada vašoj ustanovi."],
  [422, "Prijenos nije proveden. Novi nositelj mora biti nastavnik vaše ustanove i ne može biti student ovog kolegija. Sebe ne možete odabrati."],
] as const) {
  test(`a ${status} is said and the holder stays`, async ({ page }) => {
    const fake: Fake = { holder: ana, confirmed: true, status, posts: [] };
    await open(page, fake);
    await ask(page);
    await confirm(page);
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByText("Nositelj: Ana Ogledna")).toBeVisible();
    expect(fake.posts).toHaveLength(1);
  });
}

for (const [who, meanwhile, name, text] of [
  ["somebody else", iva, "Iva Zamišljena", "Prijenos nije proveden. Nositelj kolegija Ogledni seminar u međuvremenu se promijenio. Popis je osvježen, pa provjerite tko je sada nositelj."],
  ["the chosen teacher", ivo, "Ivo Primjer", "Prijenos je proveden. Ivo Primjer sada je nositelj kolegija Ogledni seminar."],
] as const) {
  test(`a 409 shows that ${who} now holds the course and sends nothing again`, async ({ page }) => {
    const fake: Fake = { holder: ana, confirmed: true, meanwhile, posts: [] };
    await open(page, fake);
    await ask(page);
    await confirm(page);
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByText(`Nositelj: ${name}`)).toBeVisible();
    expect(fake.posts).toEqual([{ holderId: IVO, expectedHolderId: ANA }]);
    expect(await serious(page)).toEqual([]);
  });
}
