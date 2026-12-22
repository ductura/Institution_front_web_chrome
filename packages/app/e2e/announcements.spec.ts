// NF-A-OBAVIJEST-WEB: /ustanova/obavijesti over a fake institution server (page.route), signed in as the fake
// AAI@EduHr account of each role. The administrator writes, previews, confirms and sees the notice listed; every
// other role is turned away before any read. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const SENT = { announcementId: "22222222-2222-4222-8222-222222222222", recipientCount: 12, emailSentCount: 3, createdAt: "2026-12-19T10:00:00.000Z" };
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");

async function server(page: Page, role: string, reply: { status: number; body: unknown } = { status: 200, body: SENT }) {
  const posts: unknown[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/admin/announcements", (route) => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({ status: reply.status, json: reply.body });
  });
  return posts;
}

test("the administrator writes, previews, confirms and sees the notice listed, with no axe findings", async ({ page }) => {
  const posts = await server(page, "institution_admin");
  await page.goto("/aplikacija/ustanova/obavijesti");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Obavijesti");
  await expect(page.getByText("U ovoj sesiji još nije poslana nijedna obavijest.")).toBeVisible();
  await page.getByLabel("Primatelji").selectOption("teachers");
  await page.getByLabel("Naslov").fill("Ogledna obavijest");
  await page.getByLabel("Tekst obavijesti").fill("Tekst obavijesti za probu.");
  await expect(page.getByText("Poslužitelj broj primatelja javlja tek nakon slanja.")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Pregledaj i pošalji" }).click();
  await expect(page.getByRole("dialog", { name: "Poslati obavijest?" })).toBeVisible();
  expect(await serious(page)).toEqual([]);
  expect(posts).toEqual([]);
  await page.getByRole("button", { name: "Pošalji obavijest" }).click();
  await expect(page.getByText("Broj primatelja: 12.")).toBeVisible();
  expect(posts).toEqual([{ audience: "teachers", title: "Ogledna obavijest", body: "Tekst obavijesti za probu.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  await expect(page.getByRole("cell", { name: "Ogledna obavijest" })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

test("a 422 says nothing was sent and lists nothing", async ({ page }) => {
  await server(page, "institution_admin", { status: 422, body: { error: "invalid_input", code: "invalid_input", messageKey: "errors.invalid_input", status: 422 } });
  await page.goto("/aplikacija/ustanova/obavijesti");
  await page.getByLabel("Naslov").fill("Naslov");
  await page.getByLabel("Tekst obavijesti").fill("Tekst");
  await page.getByRole("button", { name: "Pregledaj i pošalji" }).click();
  await page.getByRole("button", { name: "Pošalji obavijest" }).click();
  await expect(page.getByText("Ništa nije poslano.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Naslov" })).toHaveCount(0);
});

test("a 503 says it is not known whether the notice went out", async ({ page }) => {
  await server(page, "institution_admin", { status: 503, body: { error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503 } });
  await page.goto("/aplikacija/ustanova/obavijesti");
  await page.getByLabel("Naslov").fill("Naslov");
  await page.getByLabel("Tekst obavijesti").fill("Tekst");
  await page.getByRole("button", { name: "Pregledaj i pošalji" }).click();
  await page.getByRole("button", { name: "Pošalji obavijest" }).click();
  await expect(page.getByText("Nije poznato je li obavijest poslana.")).toBeVisible();
});

for (const role of ["teacher", "student"]) {
  test(`${role} is turned away and nothing is sent`, async ({ page }) => {
    const posts = await server(page, role);
    await page.goto("/aplikacija/ustanova/obavijesti");
    await expect(page.getByLabel("Tekst obavijesti")).toHaveCount(0);
    expect(posts).toEqual([]);
  });
}
