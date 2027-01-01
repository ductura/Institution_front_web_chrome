// ED-POB-14: after a real Ctrl+V "Poništi" says what it takes back, and one step takes back the paste together with the
// quotes put around it from the offer. The button keeps its name. Invented texts and the shared invented server.
import { axe, setTheme, settle } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { signedCommits } from "./fixtures/signed-commits";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const PASTE = "Ogledni mlin melje samo kad potok nabuja.";

for (const [width, height, theme] of [[1440, 900, "light"], [390, 844, "dark"]] as const) {
  test(`Poništi names the paste and takes it back with its quotes at ${width}px, ${theme}`, async ({ page, context }, info) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") return;
      const response = fake.answer("student", request.method(), path, request.postData() ?? null);
      if (response !== "hang") return route.fulfill(response);
    });
    // The quotes are put in after a point to return to, which needs the paste confirmed by the server.
    const opened = fake.answer("student", "POST", "/api/v1/evidence/open", null);
    if (opened === "hang") throw new Error("Missing work in puno");
    await signedCommits(page, JSON.parse(opened.body ?? "{}"), () => undefined);
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await setTheme(page, theme);
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.evaluate((value) => navigator.clipboard.writeText(value), PASTE);
    await page.keyboard.press("Control+V");
    await expect(sheet).toContainText(PASTE);

    const undo = page.getByRole("toolbar").getByRole("button", { name: "Poništi", exact: true });
    await expect(undo).toHaveAccessibleDescription("Poništava lijepljenje.");
    // The offer is taken later than the history joins changes by itself (500 ms).
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: /^Stavi u navodnike/u }).click();
    await expect(sheet).toContainText(`„${PASTE}”`);
    await undo.hover();
    await expect(page.getByRole("tooltip")).toContainText("Poništava lijepljenje i navodnike.");
    await settle(page);
    await axe(page, info, `ponisti-naziv-${width}`);

    await undo.click();
    await expect(sheet).not.toContainText(PASTE);
    await page.getByRole("toolbar").getByRole("button", { name: "Ponovi", exact: true }).click();
    await expect(sheet).toContainText(`„${PASTE}”`);
  });
}
