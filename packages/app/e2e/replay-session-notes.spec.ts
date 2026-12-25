// R-52 and R-84: the student says what they did in a session and which phase it was, by keyboard, at 1440 and 360 px, in both
// themes; after a reload the words are still there. Invented text only.
import { axe, setTheme } from "./a11y/check";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const SHOTS = process.env.NOTES_SHOTS;
const NOTE = "Slažem argumente za drugo poglavlje i tražim noviji izvor.";

for (const width of [1440, 360]) {
  test(`the student writes a note on a session, ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const { path } = await serveReplay(page, "student", await annotatedReplay());
    const pop = page.locator("[data-rp-window]");
    const openSessions = async () => {
      await page.goto(path + "?promjena=1");
      if (width === 360) await pop.locator("[data-rp-mobile-row]").press("Enter");
      await pop.getByRole("tab", { name: /^Sesije/ }).press("Enter");
    };
    const check = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await axe(page, info, `${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    await openSessions();
    await pop.getByRole("button", { name: "Dodaj bilješku, sesija 2" }).press("Enter");
    const dialog = pop.getByRole("dialog", { name: "Bilješka uz sesiju 2" });
    await expect(dialog.getByLabel("Što ste radili?")).toBeFocused();
    // The keys of the replay (a space, "b", "/") are letters here.
    await page.keyboard.type(`${NOTE} b/`);
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await dialog.getByRole("button", { name: "Pisanje" }).press("Enter");
    await check("r52-upis");
    await dialog.getByRole("button", { name: "Spremi" }).press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(pop.getByRole("button", { name: "Uredi bilješku, sesija 2" })).toBeFocused();

    await openSessions();
    const said = pop.locator("[data-session-note]").filter({ hasText: NOTE });
    await expect(said).toHaveCount(1);
    await expect(said).toContainText("Student o ovoj sesiji: Pisanje");
    await check("r52-sesije");
  });
}
