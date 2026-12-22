// ARH-D3: /ustanova/pravni-dodatak over a fake institution server (page.route). What is in force per language, the versions
// with their state, and a new proposal after a confirmation; a refusal never loses the written text. Invented data only.
import AxeBuilder from "@axe-core/playwright";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const ADDRESS = "/aplikacija/ustanova/pravni-dodatak";
const ME = (role: string) => me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const SHA = "a".repeat(64);
const TEXT = "Ogledni novi tekst dodatka.\n\nDrugi odlomak.";
const refusal = (status: number, code: string) => ({ status, json: { error: code, code, messageKey: `errors.${code}`, status } });
const version = (id: string, over: object) => ({
  id, language: "hr", version: Number(id), contentSha256: SHA, effectiveAt: "2026-10-01T10:00:00.000Z", proposedAt: "2026-09-15T10:00:00.000Z",
  status: "proposed", decidedByKind: null, decidedAt: null, inForceAt: null, ...over,
});
type Fake = { versions: object[]; posts: unknown[]; replies: { status: number; json: unknown }[]; denyList?: boolean };
const fresh = (over: Partial<Fake> = {}): Fake => ({
  // As the server sends them: by language, the oldest version first.
  versions: [
    version("9", { language: "en", version: 1, status: "rejected", decidedByKind: "operator", decidedAt: "2026-10-20T10:00:00.000Z" }),
    version("1", { status: "approved", decidedByKind: "app_admin", decidedAt: "2026-10-05T10:00:00.000Z", inForceAt: "2026-10-05T10:00:00.000Z" }),
    version("2", { status: "rejected", decidedByKind: "operator", decidedAt: "2026-10-20T10:00:00.000Z" }),
  ],
  posts: [], replies: [], ...over,
});

async function open(page: Page, fake: Fake, role = "institution_admin") {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/institution/legal-addendum", async (route) => {
    if (route.request().method() === "GET") {
      if (fake.denyList) return route.fulfill(refusal(403, "forbidden"));
      const hr = { version: 1, content: "Ogledni važeći tekst.\n\nDrugi odlomak.", contentSha256: SHA, inForceAt: "2026-10-05T10:00:00.000Z" };
      return route.fulfill({ json: { current: { hr, en: null }, versions: fake.versions } });
    }
    const body = JSON.parse(route.request().postData() ?? "null") as { language: string; effectiveAt: string };
    fake.posts.push(body);
    const reply = fake.replies.shift();
    if (reply) return route.fulfill(reply);
    fake.versions = [...fake.versions, version("3", { language: body.language, effectiveAt: body.effectiveAt })];
    await route.fulfill({ status: 201, json: { id: "3", version: 3, contentSha256: SHA } });
  });
  await page.goto(ADDRESS);
}
/** The form is opened on demand; after a refusal it is still open. */
async function openForm(page: Page) {
  const propose = page.getByRole("button", { name: "Predloži novi tekst" });
  await expect(propose.or(page.getByLabel("Tekst dodatka"))).toBeVisible();
  if (await propose.isVisible()) await propose.click();
}
const versionRow = (page: Page, name: string) => page.getByRole("list", { name: "Verzije" }).getByRole("listitem").filter({ hasText: name });
async function fillAndSend(page: Page) {
  await openForm(page);
  await page.getByLabel("Jezik", { exact: true }).selectOption("hr");
  await page.getByLabel("Dan stupanja na snagu").first().fill("15. 01. 2027.");
  await page.getByLabel("Tekst dodatka").fill(TEXT);
  await page.getByRole("button", { name: "Pošalji prijedlog" }).click();
  await page.getByRole("dialog", { name: "Poslati prijedlog?" }).getByRole("button", { name: "Pošalji na odobrenje" }).click();
}
const kept = async (page: Page) => {
  await expect(page.getByLabel("Tekst dodatka")).toHaveValue(TEXT);
  await expect(page.getByLabel("Jezik", { exact: true })).toHaveValue("hr");
  await expect(page.getByLabel("Dan stupanja na snagu").first()).toHaveValue(/15\. ?0?1\. ?2027/);
};
const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);

test("shows what is in force per language and every version with its state", async ({ page }) => {
  await open(page, fresh());
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pravni dodatak");
  const inForce = page.getByRole("list", { name: "Važeći dodatak" }).getByRole("listitem");
  await expect(inForce.filter({ hasText: "Hrvatski" })).toContainText("Verzija 1, vrijedi od 5. 10. 2026.");
  await expect(inForce.filter({ hasText: "Engleski" })).toContainText("Nema važećeg dodatka.");
  // Neither the text nor the form is open until asked for.
  await expect(page.getByText("Ogledni važeći tekst.")).toHaveCount(0);
  await expect(page.getByLabel("Tekst dodatka")).toHaveCount(0);
  await page.getByRole("button", { name: "Prikaži tekst: Hrvatski" }).click();
  await expect(page.getByText("Ogledni važeći tekst.")).toBeVisible();
  await expect(versionRow(page, "Hrvatski, verzija 1")).toContainText("Odobren");
  await expect(versionRow(page, "Hrvatski, verzija 1")).toContainText("Predloženo 15. 9. 2026., traženi početak 1. 10. 2026., odlučeno 5. 10. 2026., vrijedi od 5. 10. 2026.");
  await expect(versionRow(page, "Hrvatski, verzija 2")).toContainText("Odbijen");
  await expect(versionRow(page, "Hrvatski, verzija 2")).not.toContainText("vrijedi od");
  await expect(page.getByRole("list", { name: "Verzije" }).getByRole("listitem")).toContainText(["Hrvatski, verzija 2", "Hrvatski, verzija 1", "Engleski, verzija 1"]);
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Sakrij tekst: Hrvatski" }).click();
  await expect(page.getByText("Ogledni važeći tekst.")).toHaveCount(0);
});

test("main flow: a proposal goes out only after the confirmation and is shown as waiting", async ({ page }) => {
  const fake = fresh();
  await open(page, fake);
  await openForm(page);
  await expect(page.getByLabel("Jezik", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Pošalji prijedlog" }).click();
  await expect(page.getByText("Odaberite jezik dodatka.")).toBeVisible();
  await expect(page.getByText("Upišite tekst dodatka.")).toBeVisible();
  await expect(page.getByText("Upišite dan stupanja na snagu.")).toBeVisible();
  expect(await serious(page)).toEqual([]);

  await page.getByLabel("Jezik", { exact: true }).selectOption("hr");
  await page.getByLabel("Dan stupanja na snagu").first().fill("15. 01. 2027.");
  await page.getByLabel("Tekst dodatka").fill(TEXT);
  await page.getByRole("button", { name: "Pošalji prijedlog" }).click();
  const dialog = page.getByRole("dialog", { name: "Poslati prijedlog?" });
  await expect(dialog).toContainText("ne vrijedi dok ga ne odobri");
  expect(fake.posts).toEqual([]);
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Pošalji na odobrenje" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Prijedlog je poslan kao verzija 3. Na čekanju je i još ne vrijedi." })).toBeVisible();
  expect(fake.posts).toEqual([{ language: "hr", content: TEXT, effectiveAt: "2027-01-14T23:00:00.000Z" }]);
  await expect(versionRow(page, "Hrvatski, verzija 3")).toContainText("Na čekanju");
  await expect(page.getByLabel("Tekst dodatka")).toHaveCount(0);
  await openForm(page);
  await expect(page.getByLabel("Tekst dodatka")).toHaveValue("");
  await page.getByLabel("Jezik", { exact: true }).selectOption("hr");
  await expect(page.getByText("Za ovaj jezik već čeka prijedlog. Novi možete poslati")).toBeVisible();
});

for (const [status, code, text] of [
  [409, "conflict", "Za ovaj jezik već čeka prijedlog. Popis je ponovno učitan"],
  [422, "invalid_input", "Poslužitelj nije prihvatio prijedlog."],
  [503, "unavailable", "Slanje nije potvrđeno."],
  [401, "unauthorized", "Prijava je istekla i prijedlog nije poslan."],
] as const) {
  test(`a ${status} is explained and the written text stays`, async ({ page }) => {
    const fake = fresh({ replies: [refusal(status, code)] });
    await open(page, fake);
    await fillAndSend(page);
    await expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();
    await kept(page);
    // Closing the form does not drop the text either.
    await page.getByRole("button", { name: "Zatvori" }).click();
    await expect(page.getByRole("button", { name: "Predloži novi tekst" })).toBeFocused();
    await openForm(page);
    await kept(page);
    expect(fake.posts).toHaveLength(1);
    await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  });
}

test("a 403 for the second factor asks for the code and then sends the same proposal; cancelling keeps the text", async ({ page }) => {
  const fake = fresh({ replies: [refusal(403, "forbidden"), refusal(403, "forbidden")] });
  // The session's confirmation has run out by the time of the proposal; at sign-in it was still valid.
  const state = { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 9, locked: false };
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: state }));
  await page.route("**/api/v1/auth/totp/verify", (route) => route.fulfill({ status: 204 }));
  await open(page, fake);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pravni dodatak");
  state.confirmed = false;
  await fillAndSend(page);
  await expect(page.getByLabel("Kod iz aplikacije")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alert").filter({ hasText: "dodatna potvrda nije dovršena" })).toBeVisible();
  await kept(page);
  expect(fake.posts).toHaveLength(1);

  await fillAndSend(page);
  await page.getByLabel("Kod iz aplikacije").fill("123456");
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Prijedlog je poslan kao verzija 3.")).toBeVisible();
  expect(fake.posts).toHaveLength(3);
  expect(fake.posts[2]).toEqual(fake.posts[1]);
});

test("a plain 403 is not shown as sent, and a refused list shows no form", async ({ page }) => {
  const fake = fresh({ replies: [refusal(403, "forbidden")] });
  await page.route("**/api/v1/auth/second-factor", (route) =>
    route.fulfill({ json: { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 9, locked: false } }));
  await open(page, fake);
  await fillAndSend(page);
  await expect(page.getByRole("alert").filter({ hasText: "Poslužitelj ne dopušta slanje prijedloga." })).toBeVisible();
  await kept(page);
  fake.denyList = true;
  // The written text is still there, so the browser asks before the reload.
  const asked = page.waitForEvent("dialog").then(async (dialog) => { await dialog.accept(); return dialog.type(); });
  await page.reload();
  expect(await asked).toBe("beforeunload");
  await expect(page.getByRole("alert").filter({ hasText: "samo administrator ustanove" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Predloži novi tekst" })).toHaveCount(0);
  await expect(page.getByLabel("Tekst dodatka")).toHaveCount(0);
});

test("the day of validity is the institution's for a person in another zone", async ({ page }) => {
  const zone = { key: "locale.time_zone", value: "Europe/London", source: "personal", bound: null, updatedAt: "2026-10-01T10:00:00.000Z" };
  await page.route("**/api/v1/settings/personal", (route) => route.fulfill({ json: { values: [zone] } }));
  // 23:30 in London is already the next day in Zagreb: what happened reads in the person's zone, so the choice is known to be applied.
  const fake = fresh({ versions: [version("1", { language: "en", status: "approved", proposedAt: "2026-12-01T23:30:00.000Z", effectiveAt: "2027-01-31T23:00:00.000Z",
    decidedByKind: "app_admin", decidedAt: "2026-12-02T10:00:00.000Z", inForceAt: "2027-01-31T23:00:00.000Z" })] });
  await open(page, fake);
  await expect(versionRow(page, "Engleski, verzija 1")).toContainText("Predloženo 1. 12. 2026., traženi početak 1. 2. 2027., odlučeno 2. 12. 2026., vrijedi od 1. 2. 2027.");
  await openForm(page);
  await page.getByLabel("Jezik", { exact: true }).selectOption("hr");
  await page.getByLabel("Dan stupanja na snagu").first().fill("15. 01. 2027.");
  await page.getByLabel("Tekst dodatka").fill(TEXT);
  await page.getByRole("button", { name: "Pošalji prijedlog" }).click();
  const dialog = page.getByRole("dialog", { name: "Poslati prijedlog?" });
  await expect(dialog).toContainText("15. 1. 2027.");
  await dialog.getByRole("button", { name: "Pošalji na odobrenje" }).click();
  await expect(versionRow(page, "Hrvatski, verzija 3")).toContainText("traženi početak 15. 1. 2027.");
});

test("leaving with written text asks first, also when the form is closed", async ({ page }) => {
  await open(page, fresh());
  await openForm(page);
  await page.getByLabel("Tekst dodatka").fill(TEXT);
  await page.getByRole("button", { name: "Zatvori" }).click();
  const away = page.locator('a[href$="/ustanova/postavke-fakulteta"]').first();
  await away.click();
  const dialog = page.getByRole("dialog", { name: "Napustiti stranicu?" });
  await expect(dialog).toContainText("upisani tekst neće biti sačuvan");
  expect(await serious(page)).toEqual([]);
  // The safe answer has the focus, so Enter never discards the text.
  await expect(dialog.getByRole("button", { name: "Ostani na stranici" })).toBeFocused();
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  expect(await serious(page)).toEqual([]);
  await dialog.getByRole("button", { name: "Ostani na stranici" }).click();
  await expect(page).toHaveURL(new RegExp(`${ADDRESS}$`));
  await openForm(page);
  await expect(page.getByLabel("Tekst dodatka")).toHaveValue(TEXT);
  await away.click();
  await dialog.getByRole("button", { name: "Odbaci tekst i otiđi" }).click();
  await expect(page).toHaveURL(/\/ustanova\/postavke-fakulteta$/);
});

test("without written text leaving is not asked about", async ({ page }) => {
  await open(page, fresh());
  await openForm(page);
  await page.locator('a[href$="/ustanova/postavke-fakulteta"]').first().click();
  await expect(page).toHaveURL(/\/ustanova\/postavke-fakulteta$/);
});

test("a teacher does not reach the page", async ({ page }) => {
  await open(page, fresh(), "teacher");
  await expect(page.getByRole("heading", { level: 2, name: "Verzije" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Predloži novi tekst" })).toHaveCount(0);
  await expect(page.getByLabel("Tekst dodatka")).toHaveCount(0);
});
