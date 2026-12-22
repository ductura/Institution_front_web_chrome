// FUN-KOPIJA-WEB-ADMIN: /ustanova/kolegiji over a fake institution server (page.route). The administrator makes a course
// for 2027/2028 from the course of 2026/2027 with one confirmation; a 409 and a 422 are said and nothing is shown as
// created. Invented people and courses only.
import AxeBuilder from "@axe-core/playwright";
import { setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const COURSE = "11111111-1111-4111-8111-111111111111";
const GROUP_A = "22222222-2222-4222-8222-222222222222";
const GROUP_B = "55555555-5555-4555-8555-555555555555";
const T1 = "33333333-3333-4333-8333-333333333333";
const T2 = "44444444-4444-4444-8444-444444444444";
const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const ana = { givenName: "Ana", familyName: "Ogledna" };

type Fake = { posts: unknown[]; reply?: { status: number; body: unknown }; made: boolean };

async function fakeServer(page: Page, role: string, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/admin/academic-years", (route) => route.fulfill({ json: { years: fake.made ? ["2027/2028", "2026/2027"] : ["2026/2027"] } }));
  await page.route("**/api/v1/institution/teachers", (route) => route.fulfill({ json: {
    pending: [], confirmed: [
      { personId: T1, name: ana, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: false },
      { personId: T2, name: { givenName: "Ivo", familyName: "Primjer" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false },
    ],
  } }));
  await page.route("**/api/v1/institution/admin/courses**", async (route) => {
    if (route.request().method() === "POST") {
      fake.posts.push(JSON.parse(route.request().postData() ?? "null"));
      const reply = fake.reply ?? { status: 200, body: { id: "66666666-6666-4666-8666-666666666666", groups: [{ id: GROUP_A, name: "Grupa A" }, { id: GROUP_B, name: "Grupa B" }] } };
      if (reply.status === 200) fake.made = true;
      await route.fulfill({ status: reply.status, contentType: "application/json", body: JSON.stringify(reply.body) });
      return;
    }
    const year = new URL(route.request().url()).searchParams.get("academicYear");
    const courses = year === "2026/2027"
      ? [{ courseId: COURSE, name: "Ogledni seminar", students: 3, holder: { personId: T1, name: ana }, team: [],
        groups: [{ groupId: GROUP_A, name: "Grupa A", students: 2, teachers: [] }, { groupId: GROUP_B, name: "Grupa B", students: 1, teachers: [] }] }]
      : year === "2027/2028" && fake.made
        ? [{ courseId: "66666666-6666-4666-8666-666666666666", name: "Ogledni seminar", students: 0, holder: { personId: T1, name: ana }, team: [], groups: [] }]
        : [];
    await route.fulfill({ json: { academicYear: year, courses } });
  });
}

// Beside courses of the year the form is closed until one click on "Novi kolegij".
async function openForm(page: Page) {
  const toggle = page.getByRole("button", { name: "Novi kolegij", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: "Izradi kolegij" })).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

async function openTeamAndForm(page: Page) {
  await page.getByRole("button", { name: "Tim i grupe, Ogledni seminar", exact: true }).click();
  // Daniel 21. 12.: the teacher of a group is chosen in a form that opens on request.
  await page.getByRole("button", { name: "Dodaj nastavnika, Grupa A", exact: true }).click();
  await openForm(page);
}

// Measured once the rows' entrance has settled: colours caught halfway through a fade are not the screen's contrast.
const serious = async (page: Page) => {
  await settle(page);
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze())
    .violations.filter((v) => v.impact === "serious" || v.impact === "critical");
};

for (const width of [320, 390, 1280]) {
  test(`VIZ-POLIR-3: confirmed teacher options fit at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const fake: Fake = { posts: [], made: false };
    await fakeServer(page, "institution_admin", fake);
    await page.goto("/aplikacija/ustanova/kolegiji");
    // Daniel 9. 12.: the groups open under "Tim i grupe" and the form under "Novi kolegij", each with one click.
    await openTeamAndForm(page);

    for (const name of ["Nositelj kolegija", "Nastavnik grupe: Grupa A"]) {
      const field = page.getByRole("combobox", { name, exact: true });
      await expect(field).toBeVisible();
      await expect(field).toHaveValue("");
      await expect(field.locator("option:checked")).toHaveText("Potvrđeni nastavnik");
      await page.evaluate(() => document.fonts.ready);
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        const metrics = await field.evaluate((control) => {
          const element = control as HTMLSelectElement;
          const style = getComputedStyle(element);
          const context = document.createElement("canvas").getContext("2d")!;
          context.font = style.font;
          const textWidth = context.measureText(element.selectedOptions[0]!.text).width;
          const available = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          return {
            arrowRoom: available - textWidth,
            outside: Math.max(0, element.getBoundingClientRect().right - document.documentElement.clientWidth),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        expect(metrics.arrowRoom).toBeGreaterThanOrEqual(24);
        expect(metrics.outside).toBe(0);
        expect(metrics.overflow).toBe(0);
      }

      await field.focus();
      await page.keyboard.press("ArrowDown");
      await expect(field).toHaveValue(T1);
    }
    expect(fake.posts).toEqual([]);
    expect(await serious(page)).toEqual([]);
  });
}

// The action sits with the tools of the course, under its chevron.
const openTools = (page: Page) => page.getByRole("button", { name: "Tim i grupe, Ogledni seminar", exact: true }).click();

test("the administrator makes the course of 2027/2028 from the course of 2026/2027 with one confirmation", async ({ page }) => {
  const fake: Fake = { posts: [], made: false };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kolegiji");
  expect(await serious(page)).toEqual([]);

  await openTools(page);
  await page.getByRole("button", { name: "Kolegij za sljedeću godinu" }).click();
  const dialog = page.getByRole("dialog", { name: "Kolegij za sljedeću godinu" });
  await expect(dialog.getByLabel("Naziv kolegija")).toHaveValue("Ogledni seminar");
  await expect(dialog.getByLabel("Akademska godina")).toHaveValue("2027/2028");
  await expect(dialog.getByLabel("Nositelj kolegija")).toHaveValue(T1);
  await expect(dialog.getByLabel("Seminarske grupe")).toHaveValue("Grupa A\nGrupa B");
  expect(await serious(page)).toEqual([]);
  expect(fake.posts).toEqual([]);

  await dialog.getByRole("button", { name: "Izradi kolegij" }).click();
  await expect(page.getByText(/Kolegij „Ogledni seminar” je izrađen za akademsku godinu 2027\.\/2028\./)).toBeVisible();
  await expect(page.getByText(/Prenesi zadatke u drugi kolegij/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("Akademska godina", { exact: true })).toHaveValue("2027/2028");
  expect(fake.posts).toEqual([{ name: "Ogledni seminar", academicYear: "2027/2028", aiPolicy: "prohibited", holderId: T1, groups: ["Grupa A", "Grupa B"] }]);
});

test("a new course is made from the form, and the same name with other content is a 409", async ({ page }) => {
  const fake: Fake = { posts: [], made: false, reply: { status: 409, body: { error: "conflict", code: "conflict", messageKey: "errors.conflict", status: 409 } } };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await openForm(page);
  const card = page.getByRole("region", { name: "Novi kolegij" }).or(page.locator("section", { has: page.getByRole("heading", { name: "Novi kolegij" }) })).first();
  await card.getByLabel("Naziv kolegija").fill("Drugi ogledni kolegij");
  await card.getByLabel("Nositelj kolegija").selectOption(T2);
  await card.getByRole("button", { name: "Izradi kolegij" }).click();
  await expect(page.getByText(/već postoji s drukčijim sadržajem/)).toBeVisible();
  await expect(page.getByText(/je izrađen/)).toHaveCount(0);
  expect(fake.posts).toHaveLength(1);
  expect(await serious(page)).toEqual([]);
});

test("a 422 is said, and nothing is shown as created", async ({ page }) => {
  const fake: Fake = { posts: [], made: false, reply: { status: 422, body: { error: "invalid_input", code: "invalid_input", messageKey: "errors.invalid_input", status: 422 } } };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await openTools(page);
  await page.getByRole("button", { name: "Kolegij za sljedeću godinu" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Izradi kolegij" }).click();
  await expect(page.getByRole("dialog").getByText(/Poslužitelj nije prihvatio podatke/)).toBeVisible();
  await expect(page.getByText(/je izrađen/)).toHaveCount(0);
});

test("a form fault stops before any request, beside its field", async ({ page }) => {
  const fake: Fake = { posts: [], made: false };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await openForm(page);
  await page.getByRole("button", { name: "Izradi kolegij" }).click();
  await expect(page.getByText("Upišite naziv kolegija.")).toBeVisible();
  await expect(page.getByText("Odaberite nositelja kolegija.")).toBeVisible();
  expect(fake.posts).toEqual([]);
  expect(await serious(page)).toEqual([]);
});

test("a teacher does not see the page", async ({ page }) => {
  const fake: Fake = { posts: [], made: false };
  await fakeServer(page, "teacher", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await expect(page.getByRole("button", { name: /^Tim i grupe/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kolegij za sljedeću godinu" })).toHaveCount(0);
  expect(fake.posts).toEqual([]);
});

test("the course dialog fits a short phone viewport and restores keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  const fake: Fake = { posts: [], made: false };
  await fakeServer(page, "institution_admin", fake);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await openTools(page);
  const open = page.getByRole("button", { name: "Kolegij za sljedeću godinu" });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Kolegij za sljedeću godinu" });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  const submit = dialog.getByRole("button", { name: "Izradi kolegij" });
  await submit.focus();
  await expect(submit).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(dialog.locator(":focus")).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  expect(fake.posts).toEqual([]);
});
