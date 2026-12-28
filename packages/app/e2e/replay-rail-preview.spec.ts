// R-63: a change to the formatting has a position even though there is no text diff.
import { expect, test } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { settle } from "./a11y/check";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

test.use({ hasTouch: true });

for (const role of ["student", "teacher"] as const) {
  test(role + " previews formatting by pointer and touch without moving playback", async ({ page }) => {
    const record = await buildRecordV4([[
      state => state.tr.insertText("U knjižnici", 1),
      state => state.tr.addMark(1, 2, state.schema.marks.bold!.create()),
      state => state.tr.insertText(" je tiho.", state.doc.content.size - 1),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 3, record: {
      startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
    } });
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    await page.locator("details[data-replay-story] > summary").press("Enter");
    await page.getByRole("heading", { name: "Crta promjena s oznakama", exact: true }).click();
    const slider = page.locator("#rp-r");
    await expect(slider).toHaveAttribute("max", "2"); // Three playable changes, indexed from zero.
    // While the timeline unfolds the summary still owns Home and opens the full replay.
    // Focus the range once and send the rest of the keys without moving focus for it.
    await settle(page);
    await slider.focus();
    await expect(slider).toBeFocused();
    await page.keyboard.press("Home");
    const live = page.locator("[data-said]");
    await expect(slider).toHaveAttribute("aria-valuetext", "Promjena 1 od 3");
    const fullReplay = page.locator("[data-rp-window]");
    await expect(fullReplay).toBeHidden();
    await expect(slider).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toBeFocused();
    await expect(slider).toHaveAttribute("aria-valuetext", "Promjena 2 od 3, Oblikovanje");
    await expect(fullReplay).toBeHidden();
    await expect(live).toHaveText("");
    await page.keyboard.press("ArrowLeft");
    await expect(slider).toBeFocused();
    await expect(fullReplay).toBeHidden();
    await expect(slider).toHaveAttribute("aria-valuetext", "Promjena 1 od 3");
    await expect(live).toHaveText("");
    await slider.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await settle(page);
    const preview = page.locator("section[aria-labelledby=rp-timeline] small").filter({ hasText: /^Promjena 2$/ }).locator("..");
    const box = (await slider.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await expect(preview).toContainText("Oblikovanje");
    await expect(preview).not.toContainText("Stanje prije prve promjene");
    await expect(slider).toHaveValue("0");
    await page.mouse.move(1, 1);
    await expect(preview).toHaveCount(0);

    const touch = await page.context().newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await expect(preview).toContainText("Oblikovanje");
    await expect(preview).not.toContainText("Stanje prije prve promjene");
    await page.waitForTimeout(450); // A held preview, past the 400 ms tap threshold.
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touch.detach();
    await expect(preview).toHaveCount(0);
    await expect(slider).toHaveValue("0");
    await slider.tap();
    await expect(slider).toHaveValue("1");
  });
}
