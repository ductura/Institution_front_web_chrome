// PERF-1: a local, repeatable measure of typing latency in the student editor on a long document (about 15 000 words of
// invented text). Per keystroke it takes keydown -> next paint, the Event Timing entries of the key events, the long
// tasks and the frame gaps, split into "typing" and "pause" (the 400 ms debounce flush with the evidence hashing).
// The numbers are written to test-results/perf/typing-latency.json so that PERF-2 (hashing in a Web Worker) can compare
// with the baseline. The thresholds are loose on purpose: a CI runner is slower and noisier than a laptop, so they catch
// a regression of a different order of magnitude, while the exact numbers are read from the JSON and the annotation.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { CanonicalDocumentV4, NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

// Loose limits (the measured baseline is in the PR): see the header.
const LIMIT_P95_PAINT_MS = 750;
const LIMIT_LONG_TASK_MS = 1000;

const WORDS = ("kompost otpad zemlja vlaga zrak crv sloj biljka ostatak kuhinja vrt toplina razgradnja mikroorganizam " +
  "dušik ugljik miris poklopac kanta lišće trava ljuska sirovina tvar uzorak mjerenje razdoblje tjedan količina").split(" ");
const PARAGRAPHS = 500;
const WORDS_PER_PARAGRAPH = 30;
const CHARS = 200;
const BURSTS = 4;
const KEY_DELAY_MS = 70;
const PAUSE_MS = 900;

const nid = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}` as NodeId;

/** About 15 000 words of invented text: one heading and 500 paragraphs of 30 words. */
function longDocument(): CanonicalDocumentV4 {
  const nodes: CanonicalDocumentV4["nodes"] = [
    { type: "heading", id: nid(1), level: 1, children: [{ type: "text", text: "Izmišljeni dugi rad", marks: [] }] },
  ];
  for (let p = 0; p < PARAGRAPHS; p++) {
    const text = Array.from({ length: WORDS_PER_PARAGRAPH }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(" ");
    nodes.push({ type: "paragraph", id: nid(p + 2), children: [{ type: "text", text: `${text}.`, marks: [] }] });
  }
  return { schemaVersion: 4, sources: [], cover: { date: "studeni 2026.", place: "Zagreb", study: "Izmišljeni studij" }, nodes };
}

async function serve(page: Page, stored: { document: string }, commits: { at: number; length: number }[]) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") {
      const body = JSON.parse(request.postData() ?? "{}") as { document?: string };
      if (typeof body.document === "string") commits.push({ at: Date.now(), length: body.document.length });
      return;
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    const bytes = Buffer.from(stored.document, "base64");
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(bytes).digest("hex"), document: stored.document,
    } });
  });
}

type Stats = { count: number; p50: number; p95: number; max: number };
function stats(values: number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0);
  const round = (n: number) => Math.round(n * 10) / 10;
  return { count: sorted.length, p50: round(at(0.5)), p95: round(at(0.95)), max: round(sorted[sorted.length - 1] ?? 0) };
}

test.use({ viewport: { width: 1440, height: 900 } });

test("typing latency on a document of about 15 000 words (baseline for PERF-2)", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const manuscript = longDocument();
  const stored = { document: Buffer.from(canonicalizeJcs(manuscript)).toString("base64") };
  const commits: { at: number; length: number }[] = [];
  await serve(page, stored, commits);

  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  await skipGuide(page);
  await expect.poll(() => editor.locator("p").count(), { timeout: 30_000 }).toBeGreaterThan(PARAGRAPHS / 2);
  const words = await editor.evaluate((el) => (el.textContent ?? "").split(/\s+/).filter(Boolean).length);
  expect(words).toBeGreaterThan(14_000);

  // Put the caret at the end of the middle paragraph: typing in the middle of a long document is the typical case.
  await editor.locator("p").nth(Math.floor(PARAGRAPHS / 2)).click();
  await page.keyboard.press("End");
  // Let the open settle (the first journal writes of the session) so that it is not counted as typing.
  await page.waitForTimeout(2500);
  commits.length = 0;

  await page.evaluate(() => {
    const w = window as unknown as { __perf: Record<string, unknown> };
    const pm = document.querySelector('.ProseMirror[contenteditable="true"]')!;
    const keys: { start: number; paint: number | null }[] = [];
    const longTasks: { start: number; duration: number }[] = [];
    const events: { name: string; duration: number; processing: number }[] = [];
    const gaps: { at: number; gap: number }[] = [];
    let waiting = false;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const now = performance.now();
      for (const key of keys) if (key.paint === null) key.paint = now;
      waiting = false;
    };
    const mo = new MutationObserver(() => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => channel.port2.postMessage(0));
    });
    mo.observe(pm, { childList: true, characterData: true, subtree: true });
    window.addEventListener("keydown", (e) => { if (e.key.length === 1) keys.push({ start: e.timeStamp, paint: null }); }, true);
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) longTasks.push({ start: e.startTime, duration: e.duration });
      }).observe({ type: "longtask", buffered: false });
    } catch { /* longtask unsupported */ }
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as PerformanceEventTiming[]) {
          if (e.name === "keydown" || e.name === "keypress" || e.name === "keyup" || e.name === "beforeinput" || e.name === "input") {
            events.push({ name: e.name, duration: e.duration, processing: e.processingEnd - e.processingStart });
          }
        }
      }).observe({ type: "event", durationThreshold: 16, buffered: false } as PerformanceObserverInit);
    } catch { /* event timing unsupported */ }
    // Frame gaps: a hashing block of the main thread shows as a long gap between two frames.
    let last = performance.now();
    const loop = (now: number) => { gaps.push({ at: now, gap: now - last }); last = now; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    w.__perf = { keys, longTasks, events, gaps, bursts: [] as { start: number; end: number }[] };
  });

  // Realistic typing: bursts of characters with a pause after each, so that the 400 ms debounce flush lands in the pauses.
  const perBurst = Math.ceil(CHARS / BURSTS);
  // ASCII only: for characters without a key definition (š, č, ž) Playwright sends insertText and no keydown, which would not be measured.
  const sample = "Invented sentence about compost and soil moisture that is typed slowly. ";
  let typed = 0;
  for (let b = 0; b < BURSTS; b++) {
    const text = sample.repeat(4).slice(b * 3, b * 3 + perBurst);
    await page.evaluate(() => { ((window as unknown as { __perf: { bursts: { start: number; end: number }[] } }).__perf.bursts).push({ start: performance.now(), end: 0 }); });
    await page.keyboard.type(text, { delay: KEY_DELAY_MS });
    typed += text.length;
    await page.evaluate(() => { const bursts = (window as unknown as { __perf: { bursts: { start: number; end: number }[] } }).__perf.bursts; bursts[bursts.length - 1]!.end = performance.now(); });
    await page.waitForTimeout(PAUSE_MS);
  }
  await expect.poll(() => commits.length, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);

  const perf = await page.evaluate(() => (window as unknown as { __perf: unknown }).__perf) as {
    keys: { start: number; paint: number | null }[];
    longTasks: { start: number; duration: number }[];
    events: { name: string; duration: number; processing: number }[];
    gaps: { at: number; gap: number }[];
    bursts: { start: number; end: number }[];
  };

  const inTyping = (t: number) => perf.bursts.some((b) => t >= b.start - 50 && t <= b.end + 50);
  const paint = perf.keys.filter((k) => k.paint !== null).map((k) => k.paint! - k.start);
  const typingTasks = perf.longTasks.filter((t) => inTyping(t.start)).map((t) => t.duration);
  const pauseTasks = perf.longTasks.filter((t) => !inTyping(t.start)).map((t) => t.duration);
  const typingGaps = perf.gaps.filter((g) => inTyping(g.at) && g.gap < 2000).map((g) => g.gap);
  const pauseGaps = perf.gaps.filter((g) => !inTyping(g.at) && g.gap < 2000).map((g) => g.gap);
  const keyEvents = perf.events.filter((e) => e.name === "keydown" || e.name === "keypress" || e.name === "input");

  const result = {
    measuredAt: new Date().toISOString(),
    document: { words, paragraphs: PARAGRAPHS },
    typing: { characters: typed, keyDelayMs: KEY_DELAY_MS, bursts: BURSTS, pauseMs: PAUSE_MS },
    keystrokeToPaintMs: stats(paint),
    eventTimingThresholdMs: 16,
    eventTimingSlowEventsDurationMs: stats(keyEvents.map((e) => e.duration)),
    eventTimingSlowEventsProcessingMs: stats(keyEvents.map((e) => e.processing)),
    longTasksTypingMs: stats(typingTasks),
    longTasksPauseFlushMs: stats(pauseTasks),
    frameGapTypingMs: stats(typingGaps),
    frameGapPauseFlushMs: stats(pauseGaps),
    commits: commits.length,
  };
  const dir = join(testInfo.project.outputDir, "perf");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "typing-latency.json"), `${JSON.stringify(result, null, 2)}\n`);
  const line = (name: string, s: Stats) => `${name}: n=${s.count} p50=${s.p50} p95=${s.p95} max=${s.max}`;
  testInfo.annotations.push(
    { type: "perf", description: line("keystroke->paint ms", result.keystrokeToPaintMs) },
    { type: "perf", description: line("event timing (only events >= 16 ms) duration ms", result.eventTimingSlowEventsDurationMs) },
    { type: "perf", description: line("long tasks typing ms", result.longTasksTypingMs) },
    { type: "perf", description: line("long tasks pause/flush ms", result.longTasksPauseFlushMs) },
    { type: "perf", description: line("frame gap typing ms", result.frameGapTypingMs) },
    { type: "perf", description: line("frame gap pause/flush ms", result.frameGapPauseFlushMs) },
  );
  console.log(JSON.stringify(result, null, 2));
  await testInfo.attach("typing-latency.json", { body: JSON.stringify(result, null, 2), contentType: "application/json" });

  // Every typed character was measured, and the limits catch a regression of a different order of magnitude.
  expect(paint.length).toBeGreaterThan(typed * 0.9);
  expect(result.keystrokeToPaintMs.p95).toBeLessThan(LIMIT_P95_PAINT_MS);
  expect(Math.max(0, ...perf.longTasks.map((t) => t.duration))).toBeLessThan(LIMIT_LONG_TASK_MS);
});
