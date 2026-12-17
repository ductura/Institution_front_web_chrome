// ED-PISANJE-BEZ-OKVIRA (Daniel 12. 12.): the keyboard entry cue belongs in the margin.
import { expect, test } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { skipGuide } from "./fixtures/guide";
import { generatedServer } from "./viz/server";

test("the text has no frame while writing and Tab shows a cue in the margin", async ({ page }) => {
  test.setTimeout(180_000);
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/aplikacija/rad/${T1}`);
  const text = page.getByRole("textbox", { name: "Tekst rada", exact: true });
  await expect(text).toBeVisible({ timeout: 60_000 });
  await skipGuide(page);
  const ring = () => text.evaluate((el) => getComputedStyle(el).outlineStyle);

  await text.locator("p").first().click({ position: { x: 60, y: 8 } });
  await expect.poll(ring).toBe("none");
  await page.keyboard.type("a");
  await expect.poll(ring).toBe("none");

  // Leaving and coming back by keyboard shows where focus is again.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(text).toBeFocused();
  await expect.poll(ring).toBe("none");
  await expect(text).toHaveAttribute("data-manuscript-entry", "keyboard");
  await expect.poll(() => text.evaluate((el) => {
    const css = getComputedStyle(el);
    return css.boxShadow.includes(css.color) && css.boxShadow.includes("-3px 0px 0px 0px");
  })).toBe(true);
  await page.keyboard.type("b");
  await expect(text).toHaveCSS("box-shadow", "none");
  await expect.poll(ring).toBe("none");
});
