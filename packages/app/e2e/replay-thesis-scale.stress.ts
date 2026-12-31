import { test, expect } from "./fixtures/test";
import { settle } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS } from "../../../src/client/replay-record/replay-record-v4.fixture";

// One segment per writing session, supplied by the replay API fixture.
// 300 words per paragraph approximates a printed page, not an actual page count.
function section(number: number): V4Edit {
  return state => {
    const tr = state.tr;
    if (number > 1) tr.split(state.doc.content.size - 1, 1, [{
      type: state.schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-" + String(number).padStart(12, "0") },
    }]);
    const heading = "Poglavlje" + String(number).padStart(3, "0");
    return tr.insertText(heading + " " + "vrt ".repeat(299), tr.doc.content.size - 1);
  };
}

for (const count of [100, 300]) {
  test("reconstructs " + count * 300 + " words across " + count + " sessions", async ({ page }) => {
    test.setTimeout(300_000);
    const started = Date.now();
    const record = await buildRecordV4(Array.from({ length: count }, (_, i) => [section(i + 1)]));
    expect(record.ends.at(-1)!.textContent.trim().split(/\s+/)).toHaveLength(count * 300);
    // One insertion, then a paragraph split, its identity and the text of each subsequent section.
    const total = 1 + (count - 1) * 3;
    const { path, seen } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total, record: {
      startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
    } });
    await page.setViewportSize({ width: 1440, height: 900 });
    const load = Date.now();
    console.log("Prepared fixture (ms)", load - started);
    await page.goto(path);
    const panel = page.locator("[data-session-panel]");
    await expect(panel).toBeVisible({ timeout: 120_000 });
    expect(seen.pages).toEqual(Array.from({ length: count / 2 }, (_, i) => i * 2));
    const ready = Date.now();
    console.log("Session panel ready (ms)", ready - load);
    if (count === 100) {
      // These are diagnostics, not timing thresholds. Keep the final change
      // assertion independent of browser or machine speed.
      const cdp = await page.context().newCDPSession(page);
      const heapMiB = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        return Math.round((await cdp.send("Runtime.getHeapUsage")).usedSize / (1024 * 1024) * 10) / 10;
      };
      const before = await heapMiB();
      await page.getByRole("button", { name: "Reproduciraj cijeli rad", exact: true }).click();
      const modal = page.locator("[data-rp-window]");
      await modal.getByRole("button", { name: "Postavke", exact: true }).click();
      await modal.getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
      await modal.getByRole("combobox", { name: "Sve brzine", exact: true }).selectOption("16");
      await modal.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
      // The settings paused the replay.
      await modal.getByRole("button", { name: "Pokreni", exact: true }).first().click();
      const timing = await modal.evaluate(async (el, end) => {
        const slider = el.querySelector<HTMLInputElement>('input[aria-label="Položaj u zapisu"]')!;
        const start = performance.now(), intervals: number[] = [];
        let last = start;
        while (Number(slider.value) < end && last - start < 120000) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const now = performance.now();
          intervals.push(now - last);
          last = now;
        }
        intervals.sort((a, b) => a - b);
        return { elapsedMs: Math.round(last - start), frames: intervals.length,
          over50ms: intervals.filter(f => f > 50).length,
          p95ms: Math.round(intervals[Math.floor(intervals.length * .95)] ?? 0), step: Number(slider.value) };
      }, total);
      console.log({ ...timing, beforeMiB: before, afterMiB: await heapMiB() });
      await cdp.detach();
      expect(timing.step).toBe(total);
      await page.keyboard.press("Escape");
      await expect(modal).toBeHidden();
    }
    // A single sheet serves every session, including the last one in a long work.
    const periods = page.locator('[data-made] button[aria-haspopup="dialog"]');
    await periods.first().press("Enter");
    const period = page.getByRole("dialog").filter({ has: page.getByLabel("Broj sesije") });
    const number = period.getByLabel("Broj sesije");
    await number.fill(String(count));
    await number.press("Enter");
    await expect(period.locator('button[aria-pressed="true"]')).toContainText("Sesija " + count + " od " + count);
    await page.keyboard.press("Escape");
    await expect(period).toBeHidden();
    await expect(panel.getByRole("heading", { name: "Sesija " + count, exact: true })).toBeVisible();
    await expect(panel.locator("[data-work-scroll]")).toHaveCount(1);
    const sessionSheet = panel.getByRole("region", { name: "Tekst sesije " + count });
    await expect(sessionSheet).toContainText("Poglavlje" + count);
    const sessionSlider = panel.getByLabel("Mjesto u sesiji");
    await sessionSlider.press("Home");
    await expect(sessionSheet).not.toContainText("Poglavlje" + count);
    await sessionSlider.press("End");
    await expect(sessionSheet).toContainText("Poglavlje" + count);
    await periods.first().scrollIntoViewIfNeeded();
    await expect(sessionSlider).toBeFocused();
    await panel.getByRole("button", { name: "Istraži promjene" }).click();
    const view = page.locator("[data-explore]");
    await expect(view.getByLabel("Filtriraj po sesiji").locator("option")).toHaveCount(count + 1);
    await expect(view.getByText("Sesija 1, promjena 1", { exact: true })).toBeVisible();
    const search = view.getByRole("searchbox");
    const query = "Poglavlje" + count;
    const beforeSearch = Date.now();
    await search.fill(query);
    await expect(view.getByText("Sesija " + count + ", promjena " + total, { exact: true })).toBeVisible();
    const found = Date.now();
    await view.getByRole("button", { name: "Otvori u reprodukciji" }).click();
    const player = page.locator("[data-rp-window]");
    const slider = player.getByLabel("Položaj u zapisu");
    await expect(slider).toHaveValue(String(total));
    const sheet = player.getByRole("document");
    await expect(sheet).toContainText(query);
    const opened = Date.now();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(slider).toHaveValue(String(total));
    await slider.press("Home");
    await expect(sheet).toContainText("Poglavlje001");
    await expect(sheet).not.toContainText(query);
    await slider.press("End");
    await expect(sheet).toContainText(query);
    await expect(slider).toHaveValue(String(total));
    await page.keyboard.press("Escape");
    await expect(search).toHaveValue(query);
    await settle(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    console.log({ count, total, searchMs: found - beforeSearch, openMs: opened - found, totalMs: Date.now() - started });
  });
}

// 3-R23: 100 paragraphs of 300 words, two distinct writing sessions per
// paragraph. Count recorded events independently of the editor steps used
// to split a paragraph. The real recorder and replay reader verify the chain.
test("reconstructs 10000 events in 200 sessions with 30000 words", async ({ page }, info) => {
  test.setTimeout(600_000);
  const started = Date.now();
  // Two 25-second segments stay below the recorder’s 30-second limit.
  const writing = Array.from({ length: 400 }, (_, i) => ({
    at: new Date(Date.UTC(2026, 8, 1, Math.floor(i / 2), 0, (i % 2) * 25)).toISOString(),
    sessionId: "sesija-" + (Math.floor(i / 2) + 1),
  }));
  const plans = writing.map((_, i) => Array.from({ length: 25 }, (_, j): V4Edit => state => {
    const tr = state.tr;
    if (i > 0 && i % 4 === 0 && j === 0) {
      tr.split(state.doc.content.size - 1, 1, [{
        type: state.schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-" + String(i / 4 + 1).padStart(12, "0") },
      }]);
    }
    return tr.insertText("red " + (i * 25 + j + 1) + " vrt ", tr.doc.content.size - 1);
  }));
  const record = await buildRecordV4(plans, { writing });
  const expected = record.ends.at(-1)!;
  expect(expected.childCount).toBe(100);
  expect(expected.textContent.trim().split(/\s+/)).toHaveLength(30_000);
  let events = 0;
  for (const [index, raw] of record.segments.entries()) {
    const segment = JSON.parse(raw) as { sequenceFrom: number; sequenceTo: number; sessionId: string; events: unknown[] };
    expect(segment.sessionId).toBe(writing[index]!.sessionId);
    expect(segment.sequenceFrom).toBe(events + 1);
    events += segment.events.length;
    expect(segment.sequenceTo).toBe(events);
  }
  expect(events).toBe(10_000);
  const total = 10_000 + 99 * 2;
  const { path, seen, sessions } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total, sessions: Array.from({ length: 200 }, () => 2), record: {
    startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
  } });
  expect(sessions).toHaveLength(200);
  const load = Date.now();
  await page.goto(path + "?promjena=" + total);
  const player = page.locator("[data-rp-window]");
  const position = player.getByLabel("Položaj u zapisu");
  await expect(position).toHaveValue(String(total), { timeout: 180_000 });
  const paragraphs = player.getByRole("document").locator("p[data-node-id]");
  const text = Array.from({ length: 100 }, (_, i) => expected.child(i).textContent);
  // Printed page numbers sit inside paragraphs. Exclude only the generated
  // page gaps from the copy, keeping every character of the author's text.
  const read = () => paragraphs.evaluateAll(nodes => nodes.map(node => {
    const copy = node.cloneNode(true) as Element;
    copy.querySelectorAll(".ductura-page-gap").forEach(gap => gap.remove());
    return copy.textContent;
  }));
  await expect.poll(read).toEqual(text);
  expect(seen.pages).toEqual(Array.from({ length: 200 }, (_, i) => i * 2));
  const ready = Date.now();
  await position.press("Home");
  await expect(paragraphs).toHaveText(["red 1 vrt"]);
  await position.press("End");
  await expect.poll(read).toEqual(text);
  const metrics = { events, steps: total, sessions: sessions.length, fixtureMs: load - started, readyMs: ready - load, seekMs: Date.now() - ready };
  console.log(metrics);
  await info.attach("scale.json", { body: JSON.stringify(metrics), contentType: "application/json" });
});
