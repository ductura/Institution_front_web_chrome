// ED-STUD-LIJEPLJENJE-PORUKA: after a real Ctrl+V the student reads that the record keeps it as a paste and that the
// teacher sees the same, also when there is nothing to ask about. Real keys on purpose: the offers once read the text
// before the editor had applied the paste, which a dispatched paste event does not show. Invented texts and the shared invented server.
import { axe, setTheme, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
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
const RECORD = "Zapis rada ovo bilježi kao lijepljenje. Isto vidi i nastavnik.";

for (const [width, height, theme] of [[1280, 900, "light"], [390, 844, "dark"]] as const) {
  test(`Ctrl+V says what the record keeps at ${width}px, ${theme}`, async ({ page, context }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") return;
      const response = fake.answer("student", request.method(), path, request.postData());
      if (response !== "hang") return route.fulfill(response);
    });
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

    await page.keyboard.press("Enter");
    await pasteText("Kišni vrt zadržava vodu s krova.");
    await expect(offers.getByRole("group", { name: "Zalijepljeno. Što je ovo?" })).toContainText(RECORD);
    await settle(page);
    await axe(page, info, `lijepljenje-ponuda-${width}`);
    await offers.getByRole("button", { name: /^Stavi u navodnike/u }).click();
    await expect(sheet).toContainText("„Kišni vrt zadržava vodu s krova.”");

    await page.keyboard.press("Enter");
    await pasteText(PDF);
    await expect(offers.getByRole("button", { name: "Spoji retke" })).toBeVisible();
    await offers.getByRole("button", { name: "Spoji retke" }).click();
    await expect(offers.getByRole("status")).toContainText("Retci su spojeni.");
  });
}
