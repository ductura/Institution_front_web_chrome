import { createHash } from "node:crypto";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const WORK = SCREENS.find((screen) => screen.name === "student: rad")!;
const SUMMARY_TITLE = "Podaci o radu";

async function open(page: Page) {
  const server = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const answer = server.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (answer !== "hang") return route.fulfill(answer);
  });
  const doc = JSON.parse(REVISION_ZERO_JCS);
  doc.nodes.push({
    id: "11111111-1111-4111-8111-000000000022", type: "heading", level: 2,
    children: [{ type: "text", text: "Zaključak izmišljenog rada", marks: [] }],
  });
  const body = canonicalizeJcs(doc);
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
  await page.route("**/api/v1/live/**", (route) => route.fulfill({ contentType: "application/json", headers: { etag }, body }));
  await page.goto(`/aplikacija${WORK.path}/nastavnik`);
}

for (const width of [1440, 400]) {
  test(`teacher preview at ${width} px shows the paper with working outline and details panels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const heading = page.getByRole("heading", { name: "Zaključak izmišljenog rada" });
    await expect(heading).toBeVisible();
    const rail = page.getByRole("complementary", { name: "Struktura rada" });
    const panel = page.getByRole("complementary", { name: "Bočni panel" });
    if (width === 1440) {
      await expect(rail).toBeVisible();
      await expect(panel).toBeVisible();
      expect((await rail.boundingBox())!.width).toBe(288);
      expect((await panel.boundingBox())!.width).toBe(340);
      expect(Math.abs((await page.locator("article.sheet").boundingBox())!.y - 120)).toBeLessThanOrEqual(1);
    } else {
      const toggle = page.getByRole("button", { name: "Struktura rada" });
      await expect(rail).toBeHidden();
      await toggle.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
    }

    await rail.getByRole("button", { name: /Zaključak izmišljenog rada/ }).press("Enter");
    await expect(heading).toBeFocused();
    if (width === 400) {
      await expect(rail).toBeHidden();
      await page.getByRole("button", { name: "Bočni panel" }).click();
    }
    await expect(panel.getByRole("heading", { name: SUMMARY_TITLE })).toBeVisible();
    if (width === 400) {
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
    }
    await expect(page.locator("main#sadrzaj")).toHaveCount(1);
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole("link", { name: "Pisanje", exact: true }).press("Enter");
    await expect(page).toHaveURL(new RegExp(`${WORK.path}$`));
  });
}
