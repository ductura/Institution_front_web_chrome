// ARH-D3: /operater/pravni-dodaci over a fake institution server (page.route). The proposed addenda, a decision after a
// confirmation, and what is offered for an own or unreadable proposal. Made-up example data only.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ADDRESS = "/aplikacija/operater/pravni-dodaci";
type Account = "operator" | "app_admin" | "institution_admin";
const ME = (account: Account) => me({
  roles: account === "institution_admin" ? [account] : [],
  ...(account === "operator" ? { operator: true } : {}), ...(account === "app_admin" ? { appAdmin: true } : {}),
  displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" },
});
const refusal = (status: number, code: string) => ({ status, json: { error: code, code, messageKey: `errors.${code}`, status } });
const proposal = (id: string, over: object = {}) => ({
  id, institutionId: "11111111-1111-4111-8111-111111111111", institutionSlug: "izm", institutionName: "Ogledni fakultet za testove", language: "hr", version: 2,
  content: "1. Ogledni tekst dodatka.\n2. Druga ogledna odredba.", contentSha256: "a".repeat(64),
  proposedAt: "2026-12-01T10:00:00.000Z", effectiveAt: "2027-01-31T23:00:00.000Z", ownProposal: false, ...over,
});
const unreadable = (id: string, ownProposal: boolean | null, over: object = {}) =>
  ({ id, institutionId: null, institutionSlug: null, institutionName: null, ownProposal, ...over });
const fresh = (over: object = {}) => ({
  proposals: [proposal("7"), proposal("8", { institutionName: null, institutionSlug: "drugi-ogledni", language: "en", version: 1, content: "Example text.", ownProposal: true })],
  unreadable: [] as ReturnType<typeof unreadable>[], truncated: false,
  posts: [] as string[], replies: [] as ReturnType<typeof refusal>[], lists: [] as ReturnType<typeof refusal>[], confirmed: true, ...over,
});

async function open(page: Page, fake: ReturnType<typeof fresh>, account: Account = "app_admin") {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(account) }));
  // The operator's top row stays unanswered here.
  for (const path of ["health", "ready", "infrastructure/metrics**", "ops/sessions/live**", "ops/events**"]) {
    await page.route(`**/api/v1/${path}`, (route) => route.fulfill(refusal(503, "unavailable")));
  }
  await page.route("**/api/v1/institution/legal-addendum/proposals", (route) => {
    const reply = fake.lists.shift();
    if (reply?.status === 403) fake.confirmed = false;
    return route.fulfill(reply ?? { json: { proposals: fake.proposals, unreadable: fake.unreadable, truncated: fake.truncated } });
  });
  await page.route("**/api/v1/institution/legal-addendum/*/decision", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2) ?? "";
    const { approve } = route.request().postDataJSON() as { approve: boolean };
    fake.posts.push(`${id} ${approve}`);
    const reply = fake.replies.shift();
    if (reply?.status === 403) fake.confirmed = false;
    if (reply) return route.fulfill(reply);
    const effective = fake.proposals.find((row) => row.id === id)?.effectiveAt ?? null;
    fake.proposals = fake.proposals.filter((row) => row.id !== id);
    fake.unreadable = fake.unreadable.filter((row) => row.id !== id);
    return route.fulfill({ json: { id, status: approve ? "approved" : "rejected", inForceAt: approve ? effective : null } });
  });
  await page.goto(ADDRESS);
}
/** The account's authenticator app: the session is confirmed until a 403, and again once a code is given. */
async function authenticator(page: Page, fake: ReturnType<typeof fresh>) {
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({
    json: { required: true, totp: "active", webauthn: false, confirmed: fake.confirmed, recoveryCodesLeft: 5, locked: false },
  }));
  await page.route("**/api/v1/auth/totp/verify", (route) => { fake.confirmed = true; return route.fulfill({ status: 204 }); });
}
async function giveCode(page: Page) {
  await page.getByLabel("Kod iz aplikacije").fill("123456");
  await page.keyboard.press("Enter");
}
const rows = (page: Page) => page.getByRole("list", { name: "Čekaju odluku" }).getByRole("listitem");
const buttons = (page: Page, index: number) => rows(page).nth(index).getByRole("button");
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);

for (const account of ["app_admin", "operator"] as const) {
  test(`${account} reads the text and approves it after a confirmation`, async ({ page }) => {
    const fake = fresh();
    await open(page, fake, account);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pravni dodaci");
    const first = rows(page).first();
    await expect(first).toContainText("Ogledni fakultet za testove, hrvatski, verzija 2");
    await expect(first).toContainText(/Predloženo 1\.\s12\.\s2026\., traženi početak 1\.\s2\.\s2027\./);
    await expect(first).not.toContainText("Druga ogledna odredba.");
    await first.getByRole("button", { name: "Prikaži tekst" }).click();
    await expect(first).toContainText("Druga ogledna odredba.");

    await first.getByRole("button", { name: "Odobri" }).click();
    const dialog = page.getByRole("dialog", { name: "Odobriti dodatak?" });
    await expect(dialog).toContainText(/Ogledni fakultet za testove, hrvatski, verzija 2.*vrijedi od 1\.\s2\.\s2027\./);
    await expect(dialog.getByRole("button", { name: "Odustani" })).toBeFocused();
    await dialog.getByRole("button", { name: "Odustani" }).click();
    expect(fake.posts).toEqual([]);

    await first.getByRole("button", { name: "Odobri" }).click();
    await dialog.getByRole("button", { name: "Odobri dodatak" }).click();
    await expect(page.getByText(/^Dodatak je odobren i vrijedi od 1\.\s2\.\s2027\.$/)).toBeFocused();
    await expect(rows(page)).toHaveCount(1);
    expect(fake.posts).toEqual(["7 true"]);
  });
}

test("rejects the last proposal and shows that none is waiting", async ({ page }) => {
  const fake = fresh({ proposals: [proposal("7")] });
  await open(page, fake);
  await rows(page).first().getByRole("button", { name: "Odbij" }).click();
  await page.getByRole("dialog", { name: "Odbiti prijedlog?" }).getByRole("button", { name: "Odbij prijedlog" }).click();
  await expect(page.getByText("Prijedlog je odbijen.")).toBeFocused();
  await expect(page.getByText("Nema prijedloga koji čekaju odluku.")).toBeVisible();
  expect(fake.posts).toEqual(["7 false"]);
});

test("an own proposal can be read but not decided on", async ({ page }) => {
  await open(page, fresh());
  await expect(rows(page).nth(1)).toContainText("drugi-ogledni, engleski, verzija 1");
  await expect(rows(page).nth(1)).toContainText("Ovo je vaš prijedlog, pa o njemu odlučuje druga osoba.");
  await expect(buttons(page, 1)).toHaveText(["Prikaži tekst"]);
});

test("an unreadable proposal can only be rejected, and an own one not at all", async ({ page }) => {
  const fake = fresh({
    proposals: [], truncated: true,
    unreadable: [unreadable("21", false, { institutionSlug: "drugi-ogledni" }), unreadable("22", null), unreadable("23", true)],
  });
  await open(page, fake);
  await expect(rows(page)).toHaveCount(3);
  await expect(page.getByText("Nema prijedloga koji čekaju odluku.")).toHaveCount(0);
  await expect(page.getByText("Prikazani su najstariji prijedlozi.")).toBeVisible();
  await expect(rows(page).nth(0)).toContainText(/drugi-ogledni.*Tekst se ne može prikazati, pa prijedlog možete samo odbiti\..*Oznaka prijedloga 21/);
  await expect(rows(page).nth(1)).toContainText(/Nepoznata ustanova.*Nije poznato tko ga je predložio\./);
  await expect(rows(page).nth(2)).toContainText("odlučuje druga osoba");
  await expect(buttons(page, 0)).toHaveText(["Odbij"]);
  await expect(buttons(page, 1)).toHaveText(["Odbij"]);
  await expect(buttons(page, 2)).toHaveCount(0);
  await buttons(page, 1).click();
  await page.getByRole("dialog").getByRole("button", { name: "Odbij prijedlog" }).click();
  await expect(rows(page)).toHaveCount(2);
  expect(fake.posts).toEqual(["22 false"]);
});

test("a proposal decided meanwhile is reported and the list is read again", async ({ page }) => {
  const fake = fresh({ replies: [refusal(404, "not_found")] });
  await open(page, fake);
  await expect(rows(page)).toHaveCount(2);
  fake.proposals = [];
  await buttons(page, 0).filter({ hasText: "Odobri" }).click();
  await page.getByRole("button", { name: "Odobri dodatak" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Prijedlog više ne čeka odluku." })).toBeFocused();
  await expect(page.getByText("Nema prijedloga koji čekaju odluku.")).toBeVisible();
});

test("a decision asks for the code and is sent once more; a second refusal names both causes", async ({ page }) => {
  const fake = fresh({ replies: [refusal(403, "forbidden"), refusal(403, "forbidden")] });
  await authenticator(page, fake);
  await open(page, fake);
  await buttons(page, 0).filter({ hasText: "Odobri" }).click();
  await page.getByRole("button", { name: "Odobri dodatak" }).click();
  await giveCode(page);
  const alert = page.getByRole("alert").filter({ hasText: "O vlastitom prijedlogu odlučuje druga osoba" });
  await expect(alert).toContainText("sigurnosnim ključem");
  await expect(alert.getByRole("link", { name: "Otvori sigurnosni ključ" })).toHaveAttribute("href", "/aplikacija/operater/sigurnosni-kljuc");
  await expect(rows(page)).toHaveCount(2);
  expect(fake.posts).toEqual(["7 true", "7 true"]);
});

test("the list itself can ask for the code", async ({ page }) => {
  const fake = fresh({ lists: [refusal(403, "forbidden")] });
  await authenticator(page, fake);
  await open(page, fake);
  await giveCode(page);
  await expect(rows(page)).toHaveCount(2);
});

test("a list that cannot be read offers another try", async ({ page }) => {
  await open(page, fresh({ lists: [refusal(503, "unavailable"), refusal(503, "unavailable"), refusal(503, "unavailable")] }));
  const retry = page.getByRole("button", { name: "Pokušaj ponovno" });
  await expect(page.getByText("Prijedlozi se trenutačno ne mogu učitati.")).toBeVisible();
  await expect(async () => {
    if (await retry.isVisible()) await retry.click();
    await expect(rows(page)).toHaveCount(2, { timeout: 1000 });
  }).toPass();
});

test("the institution's administrator does not reach the page", async ({ page }) => {
  let reads = 0;
  page.on("request", (request) => { if (request.url().includes("/legal-addendum/proposals")) reads += 1; });
  await open(page, fresh(), "institution_admin");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nemate ovlasti za ovaj prikaz");
  await expect(page.getByRole("list", { name: "Čekaju odluku" })).toHaveCount(0);
  expect(reads).toBe(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`is accessible at 400 px in the ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 400, height: 900 });
    await open(page, fresh({ unreadable: [unreadable("22", null)], truncated: true }));
    await setTheme(page, theme);
    await buttons(page, 0).filter({ hasText: "Prikaži tekst" }).click();
    await expect(rows(page).first()).toContainText("Druga ogledna odredba.");
    for (const button of await page.locator("main li button").all()) {
      const box = await button.boundingBox();
      expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await serious(page)).toEqual([]);
    await buttons(page, 0).filter({ hasText: "Odobri" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });
}
