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
  await page.goto("/aplikacija/profil");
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
  await page.goto("/aplikacija/profil");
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
  await page.goto("/aplikacija/profil");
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
  await page.goto("/aplikacija/profil");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dvostruka potvrda privremeno je zaključana");
  await expect(page.getByLabel("Kod iz aplikacije")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Odjava" })).toBeVisible();
  expect(await serious(page)).toEqual([]);
});
