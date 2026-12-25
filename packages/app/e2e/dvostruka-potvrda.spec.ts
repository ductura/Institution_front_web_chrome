// IDE-2FA-WEB-LOGIKA: the second factor over a fake institution server (page.route). After AAI@EduHr sign-in a session that
// still needs its code sees the code screen before any page; /profil switches TOTP on (QR code, first code, ten recovery codes
// shown once); new recovery codes wait for the extra confirmation. axe on every screen. Invented people and codes only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ME = (role: string) => (me({ roles: [role], displayName: "Ana Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } }));
const SECRET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const URI = `otpauth://totp/Ductura?secret=${SECRET}&issuer=Ductura&algorithm=SHA1&digits=6&period=30`;
const CODES = ["ABCD-EFGH-IJKL-MNOP", "QRST-UVWX-YZ23-4567", "AAAA-BBBB-CCCC-DDDD", "EEEE-FFFF-GGGG-HHHH", "IIII-JJJJ-KKKK-LLLL",
  "MMMM-NNNN-OOOO-PPPP", "QQQQ-RRRR-SSSS-TTTT", "UUUU-VVVV-WWWW-XXXX", "YYYY-ZZZZ-2222-3333", "4444-5555-6666-7777"];
const RIGHT = "123456";

type State = { required: boolean; totp: "active" | "pending" | "none"; webauthn: boolean; confirmed: boolean; recoveryCodesLeft: number; locked: boolean };

const serious = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations
    .filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id);

/** The six routes of the contract over one invented state; returns what the page sent. */
async function fakeSecondFactor(page: Page, role: string, start: State) {
  const state = { ...start };
  const sent: string[] = [];
  const refuse = { status: 422, json: { error: "code_refused" } };
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME(role) }));
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: state }));
  await page.route("**/api/v1/auth/totp/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1/auth/totp/", "");
    const code = (request.postDataJSON() as { code?: string } | null)?.code;
    sent.push(code === undefined ? path : `${path} ${code}`);
    if (path === "enrolment") {
      state.totp = "pending";
      return route.fulfill({ json: { secret: SECRET, otpauthUri: URI } });
    }
    if (path === "enrolment/confirm") {
      if (code !== RIGHT) return route.fulfill(refuse);
      Object.assign(state, { totp: "active", confirmed: true, recoveryCodesLeft: 10 });
      return route.fulfill({ json: { recoveryCodes: CODES } });
    }
    if (path === "verify") {
      if (code !== RIGHT) return route.fulfill(refuse);
      state.confirmed = true;
      return route.fulfill({ status: 204 });
    }
    if (path === "recovery-codes") return route.fulfill({ json: { recoveryCodes: CODES } });
    return route.fulfill({ status: 404, json: { error: "not_found" } });
  });
  return sent;
}

test("after sign-in the administrator gives the code before any page, and a wrong code is refused", async ({ page }) => {
  const sent = await fakeSecondFactor(page, "institution_admin", { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 9, locked: false });
  await page.goto("/aplikacija/profil#postavke-potvrda");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dvostruka potvrda");
  await expect(page.getByRole("heading", { name: "Profil" })).toHaveCount(0);
  expect(await serious(page)).toEqual([]);
  await page.getByLabel("Kod iz aplikacije").fill("000000");
  await page.getByRole("button", { name: "Provjeri kod" }).click();
  await expect(page.getByText("Kod nije prihvaćen. Provjerite ga i upišite ponovno.")).toHaveAttribute("role", "alert");
  await page.getByLabel("Kod iz aplikacije").fill("123 456");
  await page.getByRole("button", { name: "Provjeri kod" }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("Dvostruka potvrda");
  await expect(page.locator("#dvostruka-potvrda")).toContainText("Uključena");
  expect(sent).toEqual(["verify 000000", "verify 123456"]);
});

test("a teacher switches TOTP on in the profile: QR code, first code, ten recovery codes shown once", async ({ page }) => {
  const sent = await fakeSecondFactor(page, "teacher", { required: false, totp: "none", webauthn: false, confirmed: false, recoveryCodesLeft: 0, locked: false });
  await page.goto("/aplikacija/profil#postavke-potvrda");
  const section = page.locator("#dvostruka-potvrda");
  await expect(section).toContainText("Isključena");
  await section.getByRole("button", { name: "Uključi dvostruku potvrdu" }).click();
  await expect(section.getByRole("img", { name: "QR kod za aplikaciju za jednokratne kodove" })).toBeVisible();
  await expect(section).toContainText("ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567");
  expect(await serious(page)).toEqual([]);
  await section.getByLabel("Kod iz aplikacije").fill(RIGHT);
  await section.getByRole("button", { name: "Uključi", exact: true }).click();
  const list = section.getByRole("list", { name: "Rezervni kodovi, deset komada" });
  await expect(list.getByRole("listitem")).toHaveText(CODES);
  await expect(section.getByRole("heading", { name: "Rezervni kodovi" })).toBeFocused();
  expect(await serious(page)).toEqual([]);
  await section.getByRole("button", { name: "Kodovi su zapisani, nastavi" }).click();
  await expect(list).toHaveCount(0);
  await expect(section).toContainText("Uključena");
  expect(sent).toEqual(["enrolment", `enrolment/confirm ${RIGHT}`]);
});

test("new recovery codes wait for the extra confirmation, and cancelling makes none", async ({ page }) => {
  const sent = await fakeSecondFactor(page, "institution_admin", { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 1, locked: false });
  await page.goto("/aplikacija/profil#postavke-potvrda");
  const section = page.locator("#dvostruka-potvrda");
  await expect(section).toContainText("Ostalo je malo rezervnih kodova");
  await section.getByRole("button", { name: "Izradi nove rezervne kodove" }).click();
  const dialog = page.getByRole("dialog", { name: "Potvrdite da ste to vi" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Odustani" }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([]);
  await section.getByRole("button", { name: "Izradi nove rezervne kodove" }).click();
  expect(await serious(page)).toEqual([]);
  await dialog.getByLabel("Kod iz aplikacije").fill(RIGHT);
  await dialog.getByRole("button", { name: "Provjeri kod" }).click();
  await expect(section.getByRole("list", { name: "Rezervni kodovi, deset komada" }).getByRole("listitem")).toHaveCount(10);
  expect(sent).toEqual([`verify ${RIGHT}`, "recovery-codes"]);
});

test("a locked second factor says so, with no code field, and sign-out stays", async ({ page }) => {
  await fakeSecondFactor(page, "institution_admin", { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 9, locked: true });
  await page.goto("/aplikacija/profil#postavke-potvrda");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dvostruka potvrda privremeno je zaključana");
  await expect(page.getByLabel("Kod iz aplikacije")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Odjava" })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});

// ARH-W1: the server asks for the second factor in the middle of the work (403 with `reason`). The session was confirmed
// when the page opened; one refused request leads to the code over the page instead of "no right". The page stays under it
// with what was typed, the refused request goes once more after the confirmation, and nothing asks in a loop.
const REFUSED = { status: 403, json: { code: "forbidden", reason: "second_factor_required" } };
const TEACHER = { personId: "33333333-3333-4333-8333-333333333333", name: { givenName: "Ana", familyName: "Ogledna" }, confirmedAt: "2026-10-01T08:00:00.000Z", forReview: false };
const COURSE = { courseId: "11111111-1111-4111-8111-111111111111", name: "Ogledni seminar", students: 3, holder: { personId: TEACHER.personId, name: TEACHER.name }, team: [], groups: [] };

/** The course page of the administrator, whose session can lose its confirmation; `asked` holds every request to the server. */
async function fakeCourses(page: Page) {
  const state: State = { required: true, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 9, locked: false };
  const server = { state, verified: true, refuseAll: false, asked: [] as string[], posts: 0 };
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.includes("/api/v1/")) server.asked.push(`${request.method()} ${pathname.split("/api/v1/")[1]}`);
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: ME("institution_admin") }));
  await page.route("**/api/v1/auth/second-factor", (route) => route.fulfill({ json: state }));
  await page.route("**/api/v1/auth/totp/verify", (route) => {
    if ((route.request().postDataJSON() as { code: string }).code !== RIGHT) return route.fulfill({ status: 422, json: { error: "code_refused" } });
    state.confirmed = server.verified;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/v1/institution/admin/academic-years", (route) => route.fulfill({ json: { years: ["2026/2027"] } }));
  await page.route("**/api/v1/institution/teachers", (route) => route.fulfill({ json: { pending: [], confirmed: [TEACHER] } }));
  await page.route("**/api/v1/institution/admin/courses**", (route) => {
    if (route.request().method() === "POST") {
      server.posts += 1;
      if (server.posts === 1) state.confirmed = false;
      if (!state.confirmed || server.refuseAll) return route.fulfill(REFUSED);
      return route.fulfill({ json: { id: "66666666-6666-4666-8666-666666666666", groups: [] } });
    }
    return route.fulfill({ json: { academicYear: "2026/2027", courses: [COURSE] } });
  });
  // The bell of the page: it asks by itself, also while the person is typing.
  await page.route("**/api/v1/notifications**", (route) => route.fulfill(state.confirmed ? { status: 503, json: { code: "unavailable" } } : REFUSED));
  return server;
}

const NAME = "Naziv koji je osoba upisala";
/** The confirmation over the page; the page under it is hidden, so by role only the cover is found. */
const cover = (page: Page) => page.getByRole("dialog", { name: "Dvostruka potvrda" });

/** Opens the page and sends the one action the server refuses for the missing factor. */
async function loseTheFactor(page: Page) {
  await page.goto("/aplikacija/ustanova/kolegiji");
  // The action sits with the tools of the course, under its chevron.
  await page.getByRole("button", { name: "Tim i grupe, Ogledni seminar", exact: true }).click();
  await page.getByRole("button", { name: "Kolegij za sljedeću godinu" }).click();
  const own = page.getByRole("dialog", { name: "Kolegij za sljedeću godinu" });
  await own.getByLabel("Naziv kolegija").fill(NAME);
  await own.getByRole("button", { name: "Izradi kolegij" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dvostruka potvrda");
}

const giveCode = async (page: Page, code: string) => {
  await page.getByLabel("Kod iz aplikacije").fill(code);
  await page.getByRole("button", { name: "Provjeri kod" }).click();
};

/**
 * The page finishes its reads and then asks the server for nothing more for a second and a half; a loop never gets there.
 * ("networkidle" would not do: it is reached once, at the first load, and the screens here change without a new one.)
 */
async function expectQuiet(page: Page, asked: readonly string[]) {
  let before = -1;
  await expect.poll(() => {
    const same = asked.length === before;
    before = asked.length;
    return same;
  }, { intervals: [1_500], timeout: 10_000, message: "the page keeps asking the server" }).toBe(true);
}

test("a 403 for the missing factor in the middle of the work leads to the code, and the page returns after it", async ({ page }) => {
  const server = await fakeCourses(page);
  await loseTheFactor(page);
  await expect(page.getByText("Kolegij može izraditi samo administrator ustanove.")).toHaveCount(0);
  // The dialog of the page was open and stays under the confirmation, out of reach.
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(cover(page).getByRole("main")).toBeFocused();
  await expect(page.getByLabel("Naziv kolegija").last()).toBeHidden();
  expect(await serious(page)).toEqual([]);
  await expectQuiet(page, server.asked);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(cover(page)).toBeVisible();

  // Until the confirmation the refused action waits; after it the server gets the same action once more.
  expect(server.posts).toBe(1);
  await giveCode(page, RIGHT);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kolegiji");
  await expect(page.getByText(`Kolegij „${NAME}” je izrađen`)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectQuiet(page, server.asked);
  expect(server.posts).toBe(2);
});

test("a 403 for a request the page sends by itself takes nothing the person has typed", async ({ page }) => {
  const server = await fakeCourses(page);
  await page.goto("/aplikacija/ustanova/kolegiji");
  await page.getByRole("button", { name: "Novi kolegij", exact: true }).click();
  const field = page.getByLabel("Naziv kolegija");
  await field.fill(NAME);
  await expectQuiet(page, server.asked);

  server.state.confirmed = false;
  const from = server.asked.length;
  // Back in the tab, the bell reads at once.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(cover(page)).toBeVisible();
  await expect(field).toBeHidden();
  await expect(field).toHaveValue(NAME);
  await giveCode(page, "000000");
  await expect(page.getByText("Kod nije prihvaćen. Provjerite ga i upišite ponovno.")).toHaveAttribute("role", "alert");
  await expect(field).toHaveValue(NAME);
  await expectQuiet(page, server.asked);
  await giveCode(page, RIGHT);
  await expect(cover(page)).toHaveCount(0);
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(NAME);
  await expect(field).toBeFocused();
  await expectQuiet(page, server.asked);
  // The page was never loaded again.
  expect(server.asked.slice(from).filter((request) => request.includes("institution/"))).toEqual([]);
  expect(server.posts).toBe(0);
});

test("a confirmation that does not succeed stays on the code screen and asks nothing in a loop", async ({ page }) => {
  const server = await fakeCourses(page);
  await loseTheFactor(page);
  await expectQuiet(page, server.asked);

  // A refused code: one request, and neither the page nor the state is read again.
  let from = server.asked.length;
  await giveCode(page, "000000");
  await expect(page.getByText("Kod nije prihvaćen. Provjerite ga i upišite ponovno.")).toHaveAttribute("role", "alert");
  await expectQuiet(page, server.asked);
  expect(server.asked.slice(from)).toEqual(["POST auth/totp/verify"]);

  // An accepted code after which the session is still not confirmed: one read of the state, then the code again.
  server.verified = false;
  from = server.asked.length;
  await giveCode(page, RIGHT);
  await expect.poll(() => server.asked.length).toBe(from + 2);
  await expect(page.getByLabel("Kod iz aplikacije")).toHaveValue("");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dvostruka potvrda");
  await expectQuiet(page, server.asked);
  expect(server.asked.slice(from)).toEqual(["POST auth/totp/verify", "GET auth/second-factor"]);
  expect(server.posts).toBe(1);
});

test("a server that keeps refusing a confirmed session does not make the page ask over and over", async ({ page }) => {
  const server = await fakeCourses(page);
  await loseTheFactor(page);
  await expectQuiet(page, server.asked);
  server.refuseAll = true;
  let from = server.asked.length;
  await giveCode(page, RIGHT);
  // The second refusal is the answer of the action: its own dialog is back over the page, with what was typed.
  const own = page.getByRole("dialog", { name: "Kolegij za sljedeću godinu" });
  await expect(own).toBeVisible();
  await expect(cover(page)).toHaveCount(0);
  await expect(own.getByLabel("Naziv kolegija")).toHaveValue(NAME);
  await expectQuiet(page, server.asked);
  const pageAsked = (requests: string[]) => requests.filter((request) => !request.includes("notifications"));
  expect(pageAsked(server.asked.slice(from))).toEqual(["POST auth/totp/verify", "GET auth/second-factor", "POST institution/admin/courses"]);

  // Pressed again: the state says the session is confirmed, so the action goes once more and the page stays.
  from = server.asked.length;
  await own.getByRole("button", { name: "Izradi kolegij" }).click();
  await expect.poll(() => server.posts).toBe(4);
  await expectQuiet(page, server.asked);
  expect(pageAsked(server.asked.slice(from))).toEqual(["POST institution/admin/courses", "GET auth/second-factor", "POST institution/admin/courses"]);
  await expect(own.getByLabel("Naziv kolegija")).toHaveValue(NAME);
});
