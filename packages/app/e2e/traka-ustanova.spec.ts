// FAK-5: the side bar names the person's institution, with its official logo when the server holds one.
// The server is the VIZ "puno" scenario over the contract's vectors; the logo is a one-pixel invented image.
import { expect, test } from "./fixtures/test";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const LOGO_URL = `/api/v1/institution/branding/logo/${"a".repeat(64)}`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const BRANDING = {
  shortLabel: "OGL", universityNameHr: "Ogledno sveučilište", universityNameEn: "Sample University",
  sourceUrl: null, permissionNote: null, updatedAt: null,
};
const logo = { url: LOGO_URL, mediaType: "image/png", width: 1, height: 1, sha256: "a".repeat(64), bytes: PNG.length };

for (const { title, branding, images, mark } of [
  { title: "the name and the logo", branding: { ...BRANDING, logo }, images: 1, mark: "" },
  { title: "the name and the abbreviation without a logo", branding: { ...BRANDING, logo: null }, images: 0, mark: "OGL" },
]) {
  test(`the side bar shows ${title}`, async ({ page }) => {
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (path === "/api/v1/institution/branding") return route.fulfill({ json: branding });
      if (path === LOGO_URL) return route.fulfill({ contentType: "image/png", body: PNG });
      const result = server.answer("teacher", req.method(), path);
      return result === "hang" ? undefined : route.fulfill(result);
    });
    await page.goto("/aplikacija/nastavnik/radovi-uz-mentora");

    const line = page.getByRole("complementary").locator("p").filter({ has: page.locator(":scope > *") }).first();
    await expect(line).toHaveText(new RegExp(`^${mark}\\S.+`));
    await expect(line.locator("img")).toHaveCount(images);
  });
}
