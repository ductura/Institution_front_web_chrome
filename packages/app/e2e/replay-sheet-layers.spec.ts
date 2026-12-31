import { mkdirSync } from "node:fs";

import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, v4Start } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const quote = "Ogledni odlomak.";
const comment = (role: "student" | "teacher") => ({
  threadId: "00000000-0000-4000-8000-0000000000d1", commentId: "00000000-0000-4000-8000-0000000000d2",
  position: 1, authorRole: "teacher", isOwn: role === "teacher", body: "Pojasni ovu rečenicu.",
  anchor: { nodeId: v4Start.firstChild!.attrs.nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
  state: "open", revision: 1, createdWindow: "2026-12-09T10:00:00.000Z", deletedWindow: null,
});

for (const role of ["student", "teacher"] as const) {
  for (const width of [390, 1440]) {
    test(`${role} sees comment marks on the sheet and turns them off, the step staying, ${width}px`, async ({ page }) => {
      const { segments, head } = await buildRecordV4([
        [s => s.tr.insertText(quote, 1)],
        [s => s.tr.insertText(" Drugi dio teksta.", s.doc.firstChild!.nodeSize - 1)],
        [s => s.tr.insertText("vaj", 2, 5)],
      ]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 3,
        record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } }, "valid", [], [comment(role)]);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(path + "?promjena=2");
      const player = page.locator("[data-rp-window]");
      const slider = player.getByLabel("Položaj u zapisu");
      await expect(slider).toHaveValue("2");
      const marks = player.locator(".comment-mark");
      await expect(marks).toHaveText(quote);
      // The switch is in the change overview, on the page behind the replay window.
      const view = page.locator("[data-explore]");
      const layer = view.getByRole("checkbox", { name: "Oznake komentara" });
      const overview = async () => {
        await page.goto(path);
        await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
        await view.getByText("Pregled od predaje ili komentara", { exact: true }).click();
      };
      const sheet = async (step: number) => {
        await page.goto(path + "?promjena=" + step);
        await expect(slider).toHaveValue(String(step));
      };
      const shoot = async (name: string) => {
        if (!process.env.SNIMKE) return;
        mkdirSync(process.env.SNIMKE, { recursive: true });
        for (const theme of ["light", "dark"] as const) {
          await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${process.env.SNIMKE}/${name}-${role}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
        }
      };
      await shoot("list");
      const text = await player.locator("[data-work-scroll]").innerText();
      await overview();
      await layer.uncheck();
      await expect(view).toContainText("Sakriveno komentara: ");
      await layer.scrollIntoViewIfNeeded();
      await shoot("prekidac");
      await sheet(2);
      await expect(player.getByText("Drugi dio teksta.").first()).toBeVisible();
      await expect(marks).toHaveCount(0);
      expect(await player.locator("[data-work-scroll]").innerText()).toBe(text);
      await overview();
      await layer.check();
      await sheet(2);
      await expect(marks).toHaveCount(1);
      // The quote no longer stands in the text: nothing is marked.
      await sheet(3);
      await expect(marks).toHaveCount(0);
    });
  }
}
