import { createHash } from "node:crypto";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const WORK = SCREENS.find((screen) => screen.name === "student: rad")!;
const SUMMARY_TITLE = "Podaci o radu";

async function open(page: Page, beforeSummary?: Promise<void>) {
  const server = generatedServer("puno");
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/process-summary") await beforeSummary;
    const answer = server.answer("student", request.method(), path, request.postData());
    if (answer !== "hang") return route.fulfill(answer);
  });
  const doc = JSON.parse(REVISION_ZERO_JCS);
  for (let index = 0; index < 24; index += 1) {
    doc.nodes.push({
      id: `11111111-1111-4111-8111-${String(100 + index).padStart(12, "0")}`, type: "paragraph",
      children: [{ type: "text", text: "Odlomak iz izmišljenog rada za provjeru pomicanja lista. ".repeat(3).trimEnd(), marks: [] }],
    });
  }
  doc.nodes.push({
    id: "11111111-1111-4111-8111-000000000022", type: "heading", level: 2,
    children: [{ type: "text", text: "Zaključak izmišljenog rada", marks: [] }],
  });
  const body = canonicalizeJcs(doc);
  const etag = `"${createHash("sha256").update(body).digest("hex")}"`;
  await page.route("**/api/v1/live/**", (route) => route.fulfill({ contentType: "application/json", headers: { etag }, body }));
  await page.goto(`/aplikacija${WORK.path}/kako-vidi-nastavnik`);
}

for (const width of [1440, 400]) {
  test(`teacher preview at ${width} px shows the paper with working outline and details panels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let releaseSummary!: () => void;
    const beforeSummary = new Promise<void>((release) => { releaseSummary = release; });
    await open(page, width === 400 ? beforeSummary : undefined);
    const heading = page.getByRole("heading", { name: "Zaključak izmišljenog rada" });
    await expect(heading).toBeVisible();
    await expect(heading).not.toBeInViewport();
    const region = width === 1440 ? "complementary" : "dialog";
    const rail = page.getByRole(region, { name: "Struktura rada" });
    const panel = page.getByRole(region, { name: "Bočni panel" });
    const chapter = rail.getByRole("button", { name: /Zaključak izmišljenog rada/ });
    if (width === 1440) {
      await expect(rail).toBeVisible();
      await expect(panel).toBeVisible();
      // The default widths are the narrow ones (ED-STUD-LIST-VELICINA: PANEL_WIDTHS.narrow; STUD-2: the student's rail 263 px).
      expect((await rail.boundingBox())!.width).toBe(263);
      expect((await panel.boundingBox())!.width).toBe(300);
      // STUD-0 (Daniel 13. 12.): the top bar is 68 px (was 48), so the sheet starts 20 px lower.
      expect(Math.abs((await page.locator("article.sheet").boundingBox())!.y - 140)).toBeLessThanOrEqual(1);
      await chapter.press("Enter");
    } else {
      const toggle = page.getByRole("button", { name: "Struktura rada" });
      await expect(rail).toBeHidden();
      await toggle.press("Enter");
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(rail.getByRole("button", { name: "Zatvori" })).toBeFocused();
      await expect(rail).toHaveCSS("width", "320px");
      await page.keyboard.press("Tab");
      await expect(chapter).toBeFocused();
      await page.keyboard.press("Enter");
    }

    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(page.locator("main#sadrzaj")).toHaveCount(1);
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    if (width === 400) {
      await expect(rail).toBeHidden();
      const toggle = page.getByRole("button", { name: "Bočni panel" });
      const close = panel.getByRole("button", { name: "Zatvori" });
      const refresh = panel.getByRole("button", { name: "Osvježi sažetak" });
      const sessions = panel.locator("summary").filter({ hasText: "Popis sesija" });
      await expect(toggle).toBeInViewport();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.press("Enter");
      await expect(close).toBeFocused();
      await expect(panel).toHaveCSS("width", "380px");
      await expect(panel.getByRole("heading", { name: SUMMARY_TITLE })).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      try {
        await expect(refresh).toBeFocused();
      } finally {
        releaseSummary();
      }
      await expect(sessions).toBeVisible();
      await expect(refresh).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(sessions).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(refresh).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();
      await close.press("Enter");
      await expect(panel).toBeHidden();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(toggle).toBeFocused();
      await toggle.press("Enter");
      await expect(close).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(toggle).toBeFocused();
    } else {
      await expect(panel.getByRole("heading", { name: SUMMARY_TITLE })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.getByRole("link", { name: "Pisanje", exact: true }).press("Enter");
    await expect(page).toHaveURL(new RegExp(`${WORK.path}$`));
  });
}
