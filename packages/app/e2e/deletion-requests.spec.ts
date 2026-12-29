// ARH-D2: /ustanova/zahtjevi-za-brisanje over a fake institution server (page.route). The waiting requests, a decision
// after a confirmation, and what the administrator sees when the server refuses. Made-up example data only.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const ADDRESS = "/aplikacija/ustanova/zahtjevi-za-brisanje";
const ME = (role: string) => me({ roles: [role], displayName: "Ana Ogledna", institution: { displayName: "Ogledni fakultet za testove" } });
const FIRST = "11111111-1111-4111-8111-111111111111";
const SECOND = "22222222-2222-4222-8222-222222222222";
const refusal = (status: number, code: string) => ({ status, json: { error: code, code, messageKey: `errors.${code}`, status } });
const request = (requestId: string, documentId: string, createdAt: string, reason: string) =>
  ({ requestId, documentId, requesterId: "33333333-3333-4333-8333-333333333333", reason, createdAt });
type Fake = { requests: ReturnType<typeof request>[]; posts: string[]; replies: ReturnType<typeof refusal>[]; list?: ReturnType<typeof refusal> };
const fresh = (over: Partial<Fake> = {}): Fake => ({
  requests: [
    request(FIRST, "aaaa1111-1111-4111-8111-111111111111", "2026-12-01T10:00:00.000Z", "Ogledni razlog: predana je pogrešna datoteka."),
    request(SECOND, "bbbb2222-2222-4222-8222-222222222222", "2026-12-03T10:00:00.000Z", "Drugi ogledni razlog."),
  ],
  posts: [], replies: [], ...over,
});

async function open(page: Page, fake: Fake, role = "institution_admin") {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/deletion-requests", (route) => route.fulfill(fake.list ?? { json: { requests: fake.requests } }));
  await page.route("**/api/v1/institution/deletion-requests/*/*", (route) => {
    const [id, decision] = new URL(route.request().url()).pathname.split("/").slice(-2) as [string, string];
    fake.posts.push(`${decision} ${id}`);
    const reply = fake.replies.shift();
    if (reply) return route.fulfill(reply);
    fake.requests = fake.requests.filter((r) => r.requestId !== id);
    return route.fulfill({ json: { outcome: decision === "approve" ? "approved" : "rejected" } });
  });
  await page.goto(ADDRESS);
}
const rows = (page: Page) => page.getByRole("list", { name: "Čekaju odluku" }).getByRole("listitem");
const choose = (page: Page, action: "Odobri" | "Odbij", index = 0) => rows(page).nth(index).getByRole("button", { name: action }).click();
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);

test("lists the waiting requests and approves one after a confirmation", async ({ page }) => {
  const fake = fresh();
  await open(page, fake);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Zahtjevi za brisanje");
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText("Ogledni razlog: predana je pogrešna datoteka.");
  await expect(rows(page).first()).toContainText("Oznaka rada aaaa1111");

  await choose(page, "Odobri");
  const dialog = page.getByRole("dialog", { name: "Odobriti brisanje rada?" });
  await expect(dialog).toContainText("Samo odobrenje ne briše rad.");
  await expect(dialog).toContainText(/Ogledni razlog: predana je pogrešna datoteka\..*oznaka rada aaaa1111.*Student vidi odobrenje\./);
  await expect(dialog.getByRole("button", { name: "Odustani" })).toBeFocused();
  await dialog.getByRole("button", { name: "Odustani" }).click();
  expect(fake.posts).toEqual([]);

  await choose(page, "Odobri");
  await dialog.getByRole("button", { name: "Odobri zahtjev" }).click();
  await expect(page.getByText("Zahtjev je odobren. Odluka je zabilježena. Samo odobrenje ne briše rad.", { exact: true })).toBeFocused();
  await expect(rows(page)).toHaveCount(1);
  expect(fake.posts).toEqual([`approve ${FIRST}`]);
});

test("rejects the last request and shows that none is waiting", async ({ page }) => {
  const fake = fresh({ requests: fresh().requests.slice(1) });
  await open(page, fake);
  await choose(page, "Odbij");
  await page.getByRole("dialog", { name: "Odbiti zahtjev?" }).getByRole("button", { name: "Odbij zahtjev" }).click();
  await expect(page.getByText("Zahtjev je odbijen.")).toBeVisible();
  await expect(page.getByText("Nema zahtjeva koji čekaju odluku.")).toBeVisible();
  expect(fake.posts).toEqual([`reject ${SECOND}`]);
});

test("a request decided meanwhile is reported and the list is read again", async ({ page }) => {
  const fake = fresh({ replies: [refusal(409, "conflict")] });
  await open(page, fake);
  await expect(rows(page)).toHaveCount(2);
  fake.requests = fake.requests.slice(1);
  await choose(page, "Odobri");
  await page.getByRole("dialog").getByRole("button", { name: "Odobri zahtjev" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "O zahtjevu je već odlučeno." })).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
});

test("asks for the second factor and sends the same decision again", async ({ page }) => {
  const fake = fresh({ replies: [refusal(403, "forbidden")] });
  const state = { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 5, locked: false };
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: state }));
  await page.route("**/api/v1/auth/totp/verify", (route) => route.fulfill({ status: 204 }));
  await open(page, fake);
  await expect(rows(page)).toHaveCount(2);
  state.confirmed = false;
  await choose(page, "Odbij", 1);
  await page.getByRole("dialog").getByRole("button", { name: "Odbij zahtjev" }).click();
  await page.getByLabel("Kod iz aplikacije").fill("123456");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Zahtjev je odbijen.")).toBeVisible();
  expect(fake.posts).toEqual([`reject ${SECOND}`, `reject ${SECOND}`]);
});

test("the list itself may ask for the second factor", async ({ page }) => {
  const fake = fresh({ list: refusal(403, "forbidden") });
  const state = { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 5, locked: false };
  // The confirmation runs out between the entry to the app and the list.
  page.on("request", (sent) => { if (sent.url().endsWith("/institution/deletion-requests")) state.confirmed = false; });
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: state }));
  await page.route("**/api/v1/auth/totp/verify", (route) => { fake.list = undefined; return route.fulfill({ status: 204 }); });
  await open(page, fake);
  await page.getByRole("dialog").getByRole("button", { name: "Odustani" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Popis nije učitan jer dodatna potvrda nije dovršena." })).toBeVisible();
  await page.getByRole("button", { name: "Pokušaj ponovno" }).click();
  await page.getByLabel("Kod iz aplikacije").fill("123456");
  await page.keyboard.press("Enter");
  await expect(rows(page)).toHaveCount(2);
});

test("an unreachable list can be tried again", async ({ page }) => {
  const fake = fresh({ list: refusal(503, "unavailable") });
  await open(page, fake);
  await expect(page.getByRole("alert").filter({ hasText: "Zahtjevi se trenutačno ne mogu učitati." })).toBeVisible();
  fake.list = undefined;
  await page.getByRole("button", { name: "Pokušaj ponovno" }).click();
  await expect(rows(page)).toHaveCount(2);
});

test("a teacher does not reach the page", async ({ page }) => {
  await open(page, fresh(), "teacher");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("list", { name: "Čekaju odluku" })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`is accessible and fits a phone, ${colorScheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 860 });
    await open(page, fresh());
    await expect(rows(page)).toHaveCount(2);
    await setTheme(page, colorScheme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // The box comes as 32-bit floats (43.99997 for a height of 44), so the noise below a hundredth of a pixel is rounded off.
    for (const button of await rows(page).getByRole("button").all()) expect(Number((await button.boundingBox())!.height.toFixed(2))).toBeGreaterThanOrEqual(44);
    expect(await serious(page)).toEqual([]);
    await choose(page, "Odobri");
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });
}
