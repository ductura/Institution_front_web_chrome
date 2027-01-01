// The comment marks of the change overview are a layer: turned off they are gone for the rest of the visit, while the
// shown step and the text stay. The record and the comment are invented.
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const comment = {
  threadId: "00000000-0000-4000-8000-0000000000e1", commentId: "00000000-0000-4000-8000-0000000000e2",
  position: 1, authorRole: "teacher", isOwn: false, body: "Ogledni komentar.", anchor: null,
  state: "open", revision: 1, createdWindow: "2026-12-09T10:00:00.000Z", deletedWindow: null,
};

test("the comment marks are turned off for the visit and the step and text stay", async ({ page }, info) => {
  const built = await buildRecordV4([[s => s.tr.insertText("Vrt ima četiri gredice.", 1)], [s => s.tr.insertText(" Jedna je prazna.", 24)]]);
  const { path } = await serveReplay(page, "student", { workId: V4_DOCUMENT_ID, total: 2,
    record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } }, "valid", [], [comment]);
  const view = page.locator("[data-explore]");
  const layer = view.getByRole("checkbox", { name: "Oznake komentara" });
  const mark = view.getByRole("button", { name: "Komentar, promjena 1" });
  const open = async (width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await page.locator('[data-session-panel] [aria-controls="rp-details"]').click();
    await view.getByText("Pregled od predaje ili komentara", { exact: true }).click();
  };
  await open(1440);
  await mark.click();
  const step = view.getByRole("list", { name: "Prije i poslije ovog trenutka" });
  const before = await step.innerText();
  await layer.focus();
  await page.keyboard.press("Space");
  await expect(layer).not.toBeChecked();
  await expect(layer).toBeFocused();
  await expect(mark).toHaveCount(0);
  expect(await step.innerText()).toBe(before);
  await open(1440);
  await expect(layer).not.toBeChecked();
  await expect(mark).toHaveCount(0);
  await layer.check();
  await expect(mark).toBeVisible();
  await axe(page, info, "slojevi");
  if (process.env.SNIMKE) {
    for (const theme of ["light", "dark"] as const) {
      for (const width of [1440, 820, 390]) {
        for (const on of [true, false]) {
          await open(width);
          await setTheme(page, theme);
          await layer.setChecked(on);
          await layer.focus();
          await layer.scrollIntoViewIfNeeded();
          await page.screenshot({ path: `${process.env.SNIMKE}/komentari-${on ? "ukljuceni" : "iskljuceni"}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
          if (!on) await layer.check();
        }
      }
    }
  }
});
