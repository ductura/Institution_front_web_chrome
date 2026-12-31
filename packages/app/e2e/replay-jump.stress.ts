// How long a jump takes in a long work, and that drawing less of the track changes neither the sheet nor the track.
// Opt-in, synthetic data only: pnpm exec playwright test -c playwright.replay-scale.config.ts replay-jump
import { writeFileSync } from "node:fs";

import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

const SHOTS = process.env.SHOTS; // A folder for screenshots of the player, when they are wanted.

test("jumps in a record of 10,000 changes", async ({ page }, info) => {
  test.setTimeout(900_000);
  // 200 writing sessions, 100 paragraphs, 30,000 words.
  const writing = Array.from({ length: 400 }, (_, i) => ({ at: new Date(Date.UTC(2026, 8, 1, Math.floor(i / 2), 0, (i % 2) * 25)).toISOString(), sessionId: "sesija-" + (Math.floor(i / 2) + 1) }));
  const plans = writing.map((_, i) => Array.from({ length: 25 }, (_, j): V4Edit => (state) => {
    const tr = state.tr;
    if (i > 0 && i % 4 === 0 && j === 0) tr.split(state.doc.content.size - 1, 1, [{ type: state.schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-" + String(i / 4 + 1).padStart(12, "0") } }]);
    return tr.insertText("red " + (i * 25 + j + 1) + " vrt ", tr.doc.content.size - 1);
  }));
  const record = await buildRecordV4(plans, { writing });
  const total = 10_000 + 99 * 2;
  const { path } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total, sessions: Array.from({ length: 200 }, () => 2),
    record: { startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {} } });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path + "?promjena=" + total);
  const player = page.locator("[data-rp-window]");
  await expect(player.getByLabel("Položaj u zapisu")).toHaveValue(String(total), { timeout: 180_000 });
  await page.waitForTimeout(1500);

  const targets = [5000, 100, 9000, 2500, 2501, 7500, 7499, 1, total, 4000, 6000, 10, 8000, 3000, total - 1, 500];
  // Timed inside the page: from the slider's input to the first frame painted after it.
  const jump = (to: number) => player.evaluate(async (el, to) => {
    const slider = el.querySelector<HTMLInputElement>('input[aria-label="Položaj u zapisu"]')!;
    await new Promise((done) => setTimeout(done, 100));
    const start = performance.now();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, String(to));
    slider.dispatchEvent(new Event("input", { bubbles: true }));
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
    return Math.round(performance.now() - start);
  }, to);
  // The text of the sheet without the page furniture, so it can be compared between two ways of arriving at a change.
  const text = () => player.getByRole("document").evaluate((el) => [...el.querySelectorAll("[data-node-id]")].map((node) => node.textContent).join("\n"));
  const times: number[] = [];
  const seen = new Map<number, string>();
  for (const [pass, order] of [targets, [...targets].reverse()].entries()) {
    for (const to of order) {
      times.push(await jump(to));
      await expect(player.getByLabel("Položaj u zapisu")).toHaveValue(String(to));
      const now = await text();
      if (pass === 0) seen.set(to, now);
      else expect(now, "the sheet at change " + to + " does not depend on where the jump came from").toBe(seen.get(to));
    }
  }
  // The session panel behind the covering player waits for it to close: it would cut its own sheet into pages at every jump.
  const behind = () => page.locator('input[aria-label="Mjesto u sesiji"]').evaluate((el: HTMLInputElement) => el.closest("[role=tabpanel]")!.textContent);
  const before = await behind();
  await jump(100);
  expect(await behind(), "the panel behind the player stays while it is open").toBe(before);
  const sorted = [...times].sort((a, b) => a - b);
  const result = { jumps: sorted.length, within150: sorted.filter((ms) => ms <= 150).length, medianMs: sorted[sorted.length >> 1], p90Ms: sorted[Math.floor(sorted.length * 0.9)], maxMs: sorted.at(-1) };
  console.log(JSON.stringify(result));
  await info.attach("jumps", { body: JSON.stringify({ result, times }), contentType: "application/json" });

  // The track as drawn, and with every part drawn (a window so wide that nothing is left out): the same picture.
  await jump(5000);
  const track = player.locator("[data-rp-track]");
  const widest = (width: number | null) => page.evaluate((width) => {
    if (width === null) delete (window as { innerWidth?: number }).innerWidth;
    else Object.defineProperty(window, "innerWidth", { configurable: true, get: () => width });
    window.dispatchEvent(new Event("resize"));
  }, width);
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, theme);
      await page.waitForTimeout(500);
      const less = await track.screenshot({ animations: "disabled" });
      const parts = await track.locator("*").count();
      await widest(1e7);
      await expect.poll(() => track.locator("*").count()).toBeGreaterThan(parts);
      expect((await track.screenshot({ animations: "disabled" })).equals(less), "track at " + width + " " + theme).toBe(true);
      await widest(null);
      if (SHOTS) writeFileSync(`${SHOTS}/igrac-${width}-${theme === "dark" ? "tamna" : "svijetla"}.jpg`, await page.screenshot({ type: "jpeg", quality: 80 }));
    }
  }
});
