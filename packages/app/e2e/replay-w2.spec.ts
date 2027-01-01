import { performance } from "node:perf_hooks";

import { setTheme } from "./a11y/check";
import { annotatedReplay, FIRST_PART, OWN_TEXT, PASTE_TEXT, SECOND_PART, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.use({ hasTouch: true, reducedMotion: "reduce" });

const insertions = [OWN_TEXT, FIRST_PART, SECOND_PART, " Završni vlastiti unos.", PASTE_TEXT];
const expectedText = (index: number) => insertions.slice(0, index).join("");

for (const role of ["student", "teacher"] as const) {
  for (const width of [390, 1440]) {
    test(`R16 R17: ${role} at ${width} follows every milestone to the exact text and returns`, async ({ page }, testInfo) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height: 844 });
      const { path, seen } = await serveReplay(page, role, await annotatedReplay(), "valid", [2, 3]);
      const writes: string[] = [];
      page.on("request", request => {
        const pathname = new URL(request.url()).pathname;
        if (!pathname.startsWith("/api/v1/") || request.method() === "GET") return;
        if (request.method() === "POST" && ["/api/v1/evidence/replay", "/api/v1/process-summary", "/api/v1/comments/list"].includes(pathname)) return;
        writes.push(request.method() + " " + pathname);
      });
      await page.goto(path);
      const player = page.locator("[data-rp-window]");
      const position = player.getByLabel("Položaj u zapisu");
      const sheet = player.getByRole("document");
      const verify = async (at: number) => {
        await expect(position).toHaveValue(String(at));
        await expect(sheet.locator("p[data-node-id]")).toHaveText(expectedText(at));
        await expect(sheet.locator('[contenteditable="true"]')).toHaveCount(0);
      };
      // The first submission ends with segment two, which contains changes 2 and 3.
      // The long pasted text is also the larger edit; the list starts in the fixed order of kinds.
      const milestones = { submission: 5, first: 3, edit: 5, suggestion: 2, text: 1 };
      await expect(page.locator("[data-session-panel]")).toBeVisible({ timeout: 20_000 });
      await expect(page.locator("[data-moment]")).toHaveCount(Object.keys(milestones).length);
      const samples = [];
      for (const [kind, at] of Object.entries(milestones)) {
        const marker = page.locator(`[data-moment="${kind}"]`);
        await marker.scrollIntoViewIfNeeded();
        const started = performance.now();
        if (width === 390) await marker.tap();
        else await marker.press("Enter");
        await verify(at);
        const shown = performance.now();
        await page.keyboard.press("Escape");
        await expect(player).toBeHidden();
        await expect(marker).toBeFocused();
        samples.push({ kind, at, openMs: shown - started, returnMs: performance.now() - shown });
      }
      await testInfo.attach("milestones.json", { body: JSON.stringify({ role, width, samples }), contentType: "application/json" });
      await page.goto(path + "?promjena=3");
      await verify(3);
      await position.press("End");
      await verify(5);
      await position.press("Home");
      await verify(1);
      const reads = seen.pages.length;
      await page.reload();
      await verify(3);
      expect(seen.pages.slice(reads)).toEqual([0, 2]);
      expect(writes).toEqual([]);
    });
  }
}

// Both roles are held to the same list, so a student and a teacher read the same moments.
for (const role of ["student", "teacher"] as const) {
  for (const width of [390, 1440]) {
    test(`R16: ${role} at ${width} reads the moments by kind and can put them in time order`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      const { path } = await serveReplay(page, role, await annotatedReplay(), "valid", [2, 3]);
      await page.goto(path);
      const list = page.getByRole("list", { name: "Ključni trenuci rada" });
      const kinds = () => list.locator("[data-moment]").evaluateAll((rows) => rows.map((row) => row.getAttribute("data-moment")));
      const byKind = ["submission", "first", "edit", "suggestion", "text"];
      await expect(list.locator("[data-moment]")).toHaveCount(byKind.length, { timeout: 20_000 });
      expect(await kinds()).toEqual(byKind);
      await expect(page.getByText("Poredano po vrsti trenutka.")).toBeVisible();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        if (process.env.SNIMKE) await list.locator("..").screenshot({ path: `${process.env.SNIMKE}/trenuci-${role}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
      const order = page.getByRole("group", { name: "Redoslijed trenutaka" });
      await order.getByRole("button", { name: "Po vremenu" }).click();
      await expect(page.getByText("Poredano po vremenu.")).toBeVisible();
      expect(await kinds()).toEqual(["text", "suggestion", "first", "edit", "submission"]);
      await order.getByRole("button", { name: "Po vrsti" }).click();
      expect(await kinds()).toEqual(byKind);
    });
  }
}
