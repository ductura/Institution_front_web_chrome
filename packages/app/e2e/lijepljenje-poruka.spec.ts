// ED-STUD-LIJEPLJENJE-PORUKA: after a real Ctrl+V the student reads that the record keeps it as a paste and that the
// teacher sees the same: with every offer, and at the first paste into the work also when there is nothing to ask about. Real keys on purpose: the offers once read the text
// before the editor had applied the paste, which a dispatched paste event does not show. Invented texts and the shared invented server.
import { axe, setTheme, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { signedCommits } from "./fixtures/signed-commits";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const PDF = [
  "Kišni vrt zadržava vodu s krova i polako je vraća u tlo kroz slo-",
  "jeve pijeska i šljunka. Biljke pritom podnose i sušu i kratko ",
  "stajanje vode, pa ih se sadi u nizu.",
  "Drugi odlomak govori o održavanju, koje je potrebno dvaput na go-",
  "dinu, u proljeće i u jesen.",
].join("\r\n");
// The shared server names the work with an id that is no UUID, which a copy never writes into the clipboard.
const FAKE_ID = "dokument-izmisljeni-zv-1";
const WORK_ID = "00000000-0000-4000-8000-0000000000a1";
const RECORD = "Zapis rada ovo bilježi kao lijepljenje. Isto vidi i nastavnik.";

for (const [width, height, theme] of [[1280, 900, "light"], [390, 844, "dark"]] as const) {
  test(`Ctrl+V says what the record keeps at ${width}px, ${theme}`, async ({ page, context }, info) => {
    // Two page loads, three accessibility scans and real clipboard input share this test budget.
    test.setTimeout(60_000);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") return;
      const response = fake.answer("student", request.method(), path.replaceAll(WORK_ID, FAKE_ID), request.postData()?.replaceAll(WORK_ID, FAKE_ID) ?? null);
      if (response !== "hang") return route.fulfill({ ...response, body: response.body?.replaceAll(FAKE_ID, WORK_ID) });
    });
    // The offered changes are made after a point to return to, which needs the pastes confirmed by the server.
    const opened = fake.answer("student", "POST", "/api/v1/evidence/open", null);
    if (opened === "hang") throw new Error("Missing work in puno");
    await signedCommits(page, JSON.parse(opened.body?.replaceAll(FAKE_ID, WORK_ID) ?? "{}"), () => undefined);
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await setTheme(page, theme);
    const pasteText = async (text: string) => {
      await page.evaluate((value) => navigator.clipboard.writeText(value), text);
      await page.keyboard.press("Control+V");
    };
    const offers = page.locator("[data-paste-offers]");
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");

    await pasteText("Prvi ogledni odlomak o mlinu.\n\nDrugi ogledni odlomak o mlinu.");
    await expect(sheet).toContainText("Drugi ogledni odlomak o mlinu.");
    await expect(offers.getByRole("status")).toHaveText(`Zalijepljeno. ${RECORD}`);
    await settle(page);
    await axe(page, info, `lijepljenje-poruka-${width}`);
    await page.keyboard.press("Escape");
    await expect(offers.getByRole("status")).toHaveCount(0);
    await pasteText(" još riječ");
    await expect(sheet).toContainText("o mlinu. još riječ");
    await expect(offers).toBeHidden();

    // The student's own sentence, cut and pasted in the same work with real keys.
    await page.keyboard.press("Shift+Home");
    await page.keyboard.press("Control+X");
    await expect(sheet).not.toContainText("još riječ");
    await page.keyboard.press("Control+V");
    await expect(sheet).toContainText("još riječ");
    await expect(offers).toBeHidden();

    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await pasteText("Kišni vrt zadržava vodu s krova.");
    await expect(offers.getByRole("group", { name: "Zalijepljeno. Što je ovo?" })).toContainText(RECORD);
    await settle(page);
    await axe(page, info, `lijepljenje-ponuda-${width}`);
    // The row under the pointer and the row with the keyboard's focus name the action in the gold of the head.
    const gold = await offers.locator("b").evaluate((node) => getComputedStyle(node).color);
    const quote = offers.getByRole("button", { name: /^Stavi u navodnike/u });
    await expect(quote.locator("span")).not.toHaveCSS("color", gold);
    await quote.hover();
    await expect(quote.locator("span")).toHaveCSS("color", gold);
    await settle(page);
    await axe(page, info, `lijepljenje-redak-${width}`);
    await quote.focus();
    await page.keyboard.press("Tab");
    await expect(offers.getByRole("button", { name: /^Bilješka uz izvor/u }).locator("span")).toHaveCSS("color", gold);
    await offers.getByRole("button", { name: /^Stavi u navodnike/u }).click();
    await expect(sheet).toContainText("„Kišni vrt zadržava vodu s krova.”");

    await page.keyboard.press("Enter");
    await pasteText(PDF);
    await expect(offers.getByRole("button", { name: "Spoji retke" })).toBeVisible();
    await offers.getByRole("button", { name: "Spoji retke" }).click();
    await expect(offers.getByRole("status")).toContainText("Retci su spojeni.");

    // Opened again on this device, the work does not say it a second time.
    await page.reload();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    // The guide was dismissed on the first visit. A second skip would wait five seconds for it to return.
    const guide = page.locator('[role="dialog"][aria-labelledby="tour-title"]');
    await expect(guide).toHaveCount(0);
    await sheet.click();
    await page.keyboard.press("Control+End");
    await pasteText(" kraj");
    await expect(sheet).toContainText("kraj");
    await expect(guide).toHaveCount(0);
    await expect(offers).toBeHidden();
  });
}
