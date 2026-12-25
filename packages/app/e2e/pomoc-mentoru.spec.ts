// R-38: the student tells the mentor they are stuck with one press, by keyboard, at 1440 and 360 px and in both themes.
// Every person and text is invented.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { axe, setTheme } from "./a11y/check";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SHOTS = process.env.HELP_SHOTS;

for (const width of [1440, 360]) {
  test(`one press tells the mentor, ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    const messages: { id: string; senderRole: string; text: string; createdAt: string }[] = [];
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path.endsWith("/messages")) {
        if (req.method() === "GET") return route.fulfill({ json: { messages } });
        messages.push({ id: `00000000-0000-4000-8000-00000000038${messages.length}`, senderRole: "student", text: (req.postDataJSON() as { text: string }).text, createdAt: "2026-11-20T10:00:00.000Z" });
        return route.fulfill({ status: 201, json: messages.at(-1)! });
      }
      const result = server.answer("student", req.method(), path);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    const skip = page.getByRole("button", { name: "Preskoči vodič" });
    await skip.waitFor({ state: "visible", timeout: 3000 }).then(() => skip.click(), () => undefined);
    if (width === 360) await page.locator('[data-student-dock=""] [data-dock="mentor"]').press("Enter");
    await page.getByRole("tab", { name: /^Rad/ }).press("Enter");
    await page.locator("summary").filter({ hasText: "Zapelo mi je" }).press("Enter");
    const help = page.locator("[data-help-request]");
    const text = await help.locator("q").innerText();
    expect(messages).toHaveLength(0);
    await help.getByRole("button", { name: "Javi mentoru" }).press("Enter");
    await expect(help.getByRole("status")).toHaveText("Poslano mentoru. Odgovor stiže u Poruke.");
    expect(messages.map((m) => m.text)).toEqual([text]);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await help.scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await axe(page, info, `r38-${width}-${theme}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/r38-${width}-${theme}.png` });
    }
  });
}
