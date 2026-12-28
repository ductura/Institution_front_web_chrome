// The head of a sheet with its X stays in view: only the body under it scrolls, never the sheet as a whole. A browser
// scrolls an `overflow: hidden` box too when it brings something in it into view, so this asks the sheet itself.
import { expect, test } from "./fixtures/test";
import { FIKSNI_DATUM, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

for (const width of [1440, 390]) {
  test(`the sheet "Uz predaju" does not scroll as a whole, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    const server = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const answer = server.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
      return answer === "hang" ? undefined : route.fulfill(answer);
    });
    await page.goto(`/aplikacija/student/radni-prostor/${T3}`);
    await page.locator("#mast").getByRole("button", { name: "Ductura, izbornik" }).click();
    await page.getByRole("button", { name: /^Uz predaju/u }).click();
    const sheet = page.getByRole("dialog", { name: "Uz predaju" });
    // The hidden headings come with the content, and lie far below the edge of the sheet.
    await expect(sheet.getByRole("heading", { name: "Sažetak rada na jednoj stranici" })).toBeAttached();
    expect(await sheet.evaluate((box) => {
      box.scrollTop = 300;
      return box.scrollTop;
    })).toBe(0);
    await expect(sheet.getByRole("button", { name: "Zatvori", exact: true }).first()).toBeInViewport({ ratio: 1 });
    // What is hidden still scrolls with the body.
    expect(await sheet.locator(":scope > div").evaluate((body) => {
      body.scrollTop = 300;
      return body.scrollTop;
    })).toBe(300);
  });
}
