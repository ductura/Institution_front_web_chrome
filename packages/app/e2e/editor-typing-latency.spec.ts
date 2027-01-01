// PERF-1: a local, repeatable measure of typing latency in the student editor on a long document (about 15 000 words of
// invented text). Per keystroke it takes keydown -> next paint, the Event Timing entries of the key events, the long
// tasks and the frame gaps, split into "typing" and "pause" (the 400 ms debounce flush with the evidence hashing).
// The numbers are written to test-results/perf/*.json and to the test annotations.
// PERF-10: CI gates on the main thread, not on paint (Daniel, 8. 12.). Headless Chromium paints through a software GPU
// with frames about 100 ms apart, so keystroke -> paint is informational only. The gates are the Event Timing processing
// p95 of the key events and the longest long task while typing and in the pauses, plus the long tasks of a large paste
// and of an image insert on the same document. Event Timing reports only events of at least 16 ms (the API floor of
// `durationThreshold`); in headless CI nearly every key event reaches it, so the p95 covers the typing.
// The long-task limits are a CI baseline with headroom (see the PR), so they catch a regression without failing on runner noise.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { CanonicalDocumentV4, NodeId } from "../../editor-core/src/document/document/schema";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import type { TestInfo } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

// E16: a run outside CI names the app version it measured too.
function localRevision(): string | null {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { return null; }
}

const work = SCREENS.find(({ name }) => name === "student: rad")!;

// CI limits: about 1.5x the highest of three CI runs of app (2/6) (typing 110, pause 137, paste 131, image 226 ms).
// The processing p95 is the owner's limit of 20 ms, not a baseline: measured 8 ms on about 14 500 words and 13-14 ms on
// about 31 900 words (three runs each, PERF-11 criterion: the lab gate and this gate use the same 20 ms).
// A developer machine is slower than the CI runner (a laptop measured typing 354, paste 313, image 331 ms), so outside
// CI every limit is three times as loose: the local run still catches a large regression and stays green otherwise.
const LOCAL = process.env.CI ? 1 : 3;
// ED-BRZINA-20MS: the owner's limit is 20 ms per letter (Daniel, 9. 12.). It is the same on the 15 000 and the 30 000+ word
// chapter and it is never loosened to make a run pass: a slower result is fixed in the editor.
const LIMIT_P95_PROCESSING_MS = 20 * LOCAL;
const LIMIT_LONG_TASK_TYPING_MS = 170 * LOCAL;
const LIMIT_LONG_TASK_PAUSE_MS = 210 * LOCAL;
const LIMIT_LONG_TASK_PASTE_MS = 200 * LOCAL;
const LIMIT_LONG_TASK_IMAGE_MS = 340 * LOCAL;

const WORDS = ("kompost otpad zemlja vlaga zrak crv sloj biljka ostatak kuhinja vrt toplina razgradnja mikroorganizam " +
  "dušik ugljik miris poklopac kanta lišće trava ljuska sirovina tvar uzorak mjerenje razdoblje tjedan količina").split(" ");
const PARAGRAPHS = 500;
// A chapter of more than 30 000 words (1100 paragraphs of 30 words = 33 000), the second size of the typing gate.
const PARAGRAPHS_LONG_CHAPTER = 1100;
const WORDS_PER_PARAGRAPH = 30;
const CHARS = 200;
const BURSTS = 4;
const KEY_DELAY_MS = 70;
const PAUSE_MS = 900;
const PASTED_PARAGRAPHS = 200;
const ATTACHMENT = "00000000-0000-4000-8000-0000000000a1";

// ED-DJELOMICNO-CRTANJE: in a long chapter a paragraph far from the screen is an empty placeholder box until it is drawn
// (long-chapter-window.ts), so a paragraph is counted as either; the numbers the specs expect are the same.
const PARAGRAPHS_OR_PLACEHOLDERS = "p, .long-chapter-placeholder";

const nid = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}` as NodeId;

/** Invented text: one heading and `paragraphCount` paragraphs of 30 words (500 give about 15 000 words). */
function longDocument(paragraphCount: number = PARAGRAPHS): CanonicalDocumentV4 {
  const nodes: CanonicalDocumentV4["nodes"] = [
    { type: "heading", id: nid(1), level: 1, children: [{ type: "text", text: "Ogledni dugi rad", marks: [] }] },
  ];
  for (let p = 0; p < paragraphCount; p++) {
    const text = Array.from({ length: WORDS_PER_PARAGRAPH }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(" ");
    nodes.push({ type: "paragraph", id: nid(p + 2), children: [{ type: "text", text: `${text}.`, marks: [] }] });
  }
  return { schemaVersion: 4, sources: [], cover: { date: "studeni 2026.", place: "Zagreb", study: "Ogledni studij" }, nodes };
}

async function serve(page: Page, stored: { document: string }, commits: { at: number; length: number }[]) {
  const fake = generatedServer("puno");
  let image: Buffer | null = null;
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    // The uploaded image is kept and read back as it was sent, as the server does.
    if (/\/attachments?(\/|$)/.test(path)) {
      if (request.method() === "POST") image = Buffer.from((JSON.parse(request.postData() ?? "{}") as { imageBase64?: string }).imageBase64 ?? "", "base64");
      if (!image) return route.fulfill({ status: 404, json: { code: "not_found" } });
      const attachmentSha256 = createHash("sha256").update(image).digest("hex");
      // As the server does, the type comes from the bytes: a photo-like PNG is now sent as a JPEG.
      const mediaType = image[0] === 0xff && image[1] === 0xd8 ? "image/jpeg" : "image/png";
      const kept = { attachmentId: ATTACHMENT, attachmentSha256, mediaType, byteSize: image.length, pixelWidth: null, pixelHeight: null };
      return route.fulfill({ json: request.method() === "POST" ? { ...kept, created: true } : { ...kept, imageBase64: image.toString("base64") } });
    }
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

type Probe = {
  keys: { start: number; paint: number | null }[];
  longTasks: { start: number; duration: number }[];
  events: { name: string; duration: number; processing: number }[];
  gaps: { at: number; gap: number }[];
  bursts: { start: number; end: number }[];
  /** How many times the page gaps of the sheet were taken out or put in. */
  pageDraws: number;
};

test.use({ viewport: { width: 1440, height: 900 } });
// ZEL-WEB-LATENCIJA-STABILNO: the CI runner has four cores and three workers, so a test of another file (or of this one)
// running at the same time took CPU from the measured page: the same code measured 11-17 ms one run and 20-28 ms the
// next on the 30 000+ word chapter. The built-in `-exclusive-` lock starts each test of this file only when no other test
// runs and starts no other test until it ends, so the gates measure the editor and not its neighbours. The limits stay.
test.describe.configure({ lock: "-exclusive-" });

/** Opens the long document with the caret at the end of the middle paragraph, after the open has settled. */
async function openLongDocument(page: Page, commits: { at: number; length: number }[], paragraphs: number = PARAGRAPHS) {
  const stored = { document: Buffer.from(canonicalizeJcs(longDocument(paragraphs))).toString("base64") };
  await serve(page, stored, commits);
  const navigationStart = performance.now();
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 30_000 });
  const editorVisibleMs = performance.now() - navigationStart;
  await skipGuide(page);
  // On a slow mobile open the first-visit tour can appear after skipGuide's initial wait.
  if (page.viewportSize()?.width === 360) {
    await page.addLocatorHandler(page.getByRole("button", { name: "Preskoči vodič" }),
      (button) => button.click(), { noWaitAfter: true });
  }
  await expect.poll(() => editor.locator(PARAGRAPHS_OR_PLACEHOLDERS).count(), { timeout: 30_000 }).toBeGreaterThan(paragraphs / 2);
  // The DOM joins adjacent paragraphs and contains page numbers and placeholders. Count
  // the opened document before sampling, without asking the browser to lay out the text.
  const words = await editor.evaluate((el) => {
    type Doc = { content: { size: number }; textBetween(from: number, to: number, separator: string): string };
    const { doc } = (el as unknown as { editor: { state: { doc: Doc } } }).editor.state;
    return doc.textBetween(0, doc.content.size, " ").split(/\s+/).filter(Boolean).length;
  });
  expect(words).toBe(paragraphs * WORDS_PER_PARAGRAPH + 3); // Plus the three words in the heading.
  // Typing in the middle of a long document is the typical case.
  const middle = editor.locator(PARAGRAPHS_OR_PLACEHOLDERS).nth(Math.floor(paragraphs / 2));
  if (page.viewportSize()?.width === 360) {
    // At 200 pages the paragraph centre is a non-editable page break. Scroll the placeholder
    // into view first, then click a visible line of the actual text, never the page number.
    await middle.scrollIntoViewIfNeeded();
    await expect(middle).toHaveAttribute("data-node-id", nid(Math.floor(paragraphs / 2) + 2));
    const position = await middle.evaluate((paragraph) => {
      const box = paragraph.getBoundingClientRect();
      const range = document.createRange();
      for (const child of paragraph.childNodes) {
        if (child.nodeType !== Node.TEXT_NODE) continue;
        range.selectNodeContents(child);
        for (const line of range.getClientRects()) {
          if (!line.width || !line.height) continue;
          const x = line.left + line.width / 2;
          const y = line.top + line.height / 2;
          if (document.elementFromPoint(x, y) === paragraph) return { x: x - box.left, y: y - box.top };
        }
      }
      throw new Error("No visible line of text in the middle paragraph");
    });
    await middle.click({ position });
  } else {
    await middle.click();
  }
  await page.keyboard.press("End");
  // Let the open settle (the first journal writes of the session) so that it is not counted.
  await page.waitForTimeout(2500);
  commits.length = 0;
  return { editor, words, editorVisibleMs };
}

/** Starts the observers: keystroke -> paint, long tasks, Event Timing of the key events and frame gaps. */
async function startProbe(page: Page, editorKeysOnly = false) {
  await page.evaluate((editorKeysOnly) => {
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
    window.addEventListener("keydown", (e) => {
      if (editorKeysOnly && (!(e.target instanceof Node) || !pm.contains(e.target))) return;
      if (e.key.length === 1) keys.push({ start: e.timeStamp, paint: null });
    }, true);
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
    const perf = { keys, longTasks, events, gaps, bursts: [] as { start: number; end: number }[], pageDraws: 0 };
    const isGap = (node: Node) => node instanceof HTMLElement && node.classList.contains("ductura-page-gap");
    new MutationObserver((records) => {
      if (records.some((r) => [...r.addedNodes, ...r.removedNodes].some(isGap))) perf.pageDraws += 1;
    }).observe(pm.parentElement!, { childList: true, subtree: true });
    w.__perf = perf;
  }, editorKeysOnly);
}

const readProbe = (page: Page) => page.evaluate(() => (window as unknown as { __perf: unknown }).__perf) as Promise<Probe>;
const pageNow = (page: Page) => page.evaluate(() => performance.now());

/** Writes the numbers to test-results/perf/<file>, the annotations and the report attachment. */
async function report(testInfo: TestInfo, file: string, result: Record<string, unknown>, lines: [string, Stats][]) {
  const dir = join(testInfo.project.outputDir, "perf");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), `${JSON.stringify(result, null, 2)}\n`);
  for (const [name, s] of lines) testInfo.annotations.push({ type: "perf", description: `${name}: n=${s.count} p50=${s.p50} p95=${s.p95} max=${s.max}` });
  console.log(JSON.stringify(result, null, 2));
  await testInfo.attach(file, { body: JSON.stringify(result, null, 2), contentType: "application/json" });
}

/** Opens a document of `paragraphs`, types into its middle in bursts with pauses and reports what it measured to `file`. */
async function typeAndMeasure(page: Page, testInfo: TestInfo, paragraphs: number, file: string, mobile?: { cpuSlowdown: number; bursts: number; chars: number }) {
  const commits: { at: number; length: number }[] = [];
  const { editor, words, editorVisibleMs } = await openLongDocument(page, commits, paragraphs);
  // Measure real editor input on desktop too. A keydown outside the document is not a sample.
  await expect(editor).toBeFocused();
  const target = await editor.evaluate((el) => {
    type Point = { index(depth: number): number; parentOffset: number; parent: { textContent: string } };
    const { selection } = (el as unknown as { editor: { state: { selection: { empty: boolean; $from: Point } } } }).editor.state;
    if (!selection.empty) throw new Error("Expected a caret before typing");
    const at = selection.$from;
    return { index: at.index(0), offset: at.parentOffset, text: at.parent.textContent };
  });
  expect(target.index).toBe(1 + Math.floor(paragraphs / 2));
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: mobile.cpuSlowdown });
  }
  await startProbe(page, true);

  // Realistic typing: bursts of characters with a pause after each, so that the 400 ms debounce flush lands in the pauses.
  const bursts = mobile?.bursts ?? BURSTS;
  const perBurst = Math.ceil((mobile?.chars ?? CHARS) / bursts);
  // ASCII only: for characters without a key definition (š, č, ž) Playwright sends insertText and no keydown, which would not be measured.
  const sample = "Invented sentence about compost and soil moisture that is typed slowly. ";
  const burstText = (b: number) => sample.repeat(4).slice(b * 3, b * 3 + perBurst);
  let typed = 0;
  for (let b = 0; b < bursts; b++) {
    const text = burstText(b);
    await page.evaluate(() => { ((window as unknown as { __perf: Probe }).__perf.bursts).push({ start: performance.now(), end: 0 }); });
    await page.keyboard.type(text, { delay: KEY_DELAY_MS });
    typed += text.length;
    await page.evaluate(() => { const bursts = (window as unknown as { __perf: Probe }).__perf.bursts; bursts[bursts.length - 1]!.end = performance.now(); });
    await page.waitForTimeout(PAUSE_MS);
  }
  await expect.poll(() => commits.length, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);

  const perf = await readProbe(page);
  {
    // Read the document model after the final sample. Keydown alone cannot prove text was inserted.
    const actual = await editor.evaluate((el, index) => {
      type Doc = { child(index: number): { textContent: string } };
      return (el as unknown as { editor: { state: { doc: Doc } } }).editor.state.doc.child(index).textContent;
    }, target.index);
    const inserted = Array.from({ length: bursts }, (_, b) => burstText(b)).join("");
    expect(actual).toBe(target.text.slice(0, target.offset) + inserted + target.text.slice(target.offset));
    expect(perf.keys).toHaveLength(typed);
  }
  const inTyping = (t: number) => perf.bursts.some((b) => t >= b.start - 50 && t <= b.end + 50);
  const paint = perf.keys.filter((k) => k.paint !== null).map((k) => k.paint! - k.start);
  const typingTasks = perf.longTasks.filter((t) => inTyping(t.start)).map((t) => t.duration);
  const pauseTasks = perf.longTasks.filter((t) => !inTyping(t.start)).map((t) => t.duration);
  const typingGaps = perf.gaps.filter((g) => inTyping(g.at) && g.gap < 2000).map((g) => g.gap);
  const pauseGaps = perf.gaps.filter((g) => !inTyping(g.at) && g.gap < 2000).map((g) => g.gap);
  const keyEvents = perf.events.filter((e) => e.name === "keydown" || e.name === "keypress" || e.name === "input");

  const browser = page.context().browser()!;
  const result = {
    editorVisibleMs,
    runtime: {
      browser: browser.browserType().name(), version: browser.version(),
      platform: process.platform, arch: process.arch, parallelism: availableParallelism(),
      viewport: page.viewportSize(), project: testInfo.project.name,
      revision: process.env.GITHUB_SHA ?? localRevision(),
    },
    measuredAt: new Date().toISOString(),
    document: { words, paragraphs },
    ...(mobile && { emulation: { viewport: page.viewportSize(), cpuSlowdown: mobile.cpuSlowdown } }),
    typing: { characters: typed, keyDelayMs: KEY_DELAY_MS, bursts, pauseMs: PAUSE_MS },
    keystrokeToPaintMs: stats(paint),
    eventTimingThresholdMs: 16,
    eventTimingSlowEventsDurationMs: stats(keyEvents.map((e) => e.duration)),
    eventTimingSlowEventsProcessingMs: stats(keyEvents.map((e) => e.processing)),
    longTasksTypingMs: stats(typingTasks),
    longTasksPauseFlushMs: stats(pauseTasks),
    frameGapTypingMs: stats(typingGaps),
    frameGapPauseFlushMs: stats(pauseGaps),
    pageDraws: perf.pageDraws,
    commits: commits.length,
  };
  await report(testInfo, file, result, [
    ["keystroke->paint ms (informational)", result.keystrokeToPaintMs],
    ["event timing (only events >= 16 ms) processing ms", result.eventTimingSlowEventsProcessingMs],
    ["event timing (only events >= 16 ms) duration ms", result.eventTimingSlowEventsDurationMs],
    ["long tasks typing ms", result.longTasksTypingMs],
    ["long tasks pause/flush ms", result.longTasksPauseFlushMs],
    ["frame gap typing ms", result.frameGapTypingMs],
    ["frame gap pause/flush ms", result.frameGapPauseFlushMs],
  ]);

  return { typed, paint, typingTasks, pauseTasks, result };
}

for (const { label, paragraphs, file } of [
  { label: "about 15 000 words", paragraphs: PARAGRAPHS, file: "typing-latency.json" },
  { label: "more than 30 000 words", paragraphs: PARAGRAPHS_LONG_CHAPTER, file: "typing-latency-30k.json" },
]) {
test(`typing on a document of ${label} stays within the main-thread limits`, async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const { typed, paint, typingTasks, pauseTasks, result } = await typeAndMeasure(page, testInfo, paragraphs, file);

  // Every typed character was measured; the gates are on the main thread (see the header).
  expect(paint.length).toBeGreaterThan(typed * 0.9);
  expect(result.eventTimingSlowEventsProcessingMs.p95).toBeLessThan(LIMIT_P95_PROCESSING_MS);
  expect(Math.max(0, ...typingTasks)).toBeLessThan(LIMIT_LONG_TASK_TYPING_MS);
  expect(Math.max(0, ...pauseTasks)).toBeLessThan(LIMIT_LONG_TASK_PAUSE_MS);
});
}

// ED-POB-18 (D-7): the standing benchmark of typing on works of 100, 200 and 300 pages of 300 words. The numbers
// (keystroke -> paint among them) are reported for every size; what fails the run is the processing of a key.
const PARAGRAPHS_PER_PAGE = 300 / WORDS_PER_PARAGRAPH;
const LIMIT_BENCHMARK_P95_MS = 50 * LOCAL;
// The sheet is measured four times a second while typing; it is drawn anew only when a page really changed. The 200
// characters add about three lines, so a few draws are right; drawing after every measure gave about 70 and stopped the
// typing for a quarter of a second each time on 300 pages.
const LIMIT_PAGE_DRAWS = 12;

for (const pages of [100, 200, 300]) {
test(`benchmark: typing on a work of ${pages} pages`, async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const { typed, paint, result } = await typeAndMeasure(page, testInfo, pages * PARAGRAPHS_PER_PAGE, `typing-benchmark-${pages}.json`);
  expect(paint.length).toBeGreaterThan(typed * 0.9);
  expect(result.eventTimingSlowEventsProcessingMs.p95).toBeLessThan(LIMIT_BENCHMARK_P95_MS);
  expect(result.pageDraws).toBeLessThanOrEqual(LIMIT_PAGE_DRAWS);
});
}

// EF-59/85: emulate a small phone with a slow CPU during typing only. Two short bursts keep
// the exclusive run bounded. Collect a baseline separately from the desktop latency gates.
// From packages/app: MOBILE_TYPING=1 pnpm exec playwright test editor-typing-latency.spec.ts --workers=1 -g "mobile typing benchmark.*300 pages"
if (process.env.MOBILE_TYPING === "1") test.describe("mobile typing benchmark", () => {
  test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true });
  for (const pages of [100, 200, 300]) {
    test(`typing on a work of ${pages} pages with 4x CPU slowdown`, async ({ page }, testInfo) => {
      test.setTimeout(420_000);
      const { typed, paint } = await typeAndMeasure(page, testInfo, pages * PARAGRAPHS_PER_PAGE,
        `typing-mobile-${pages}.json`, { cpuSlowdown: 4, bursts: 2, chars: 40 });
      expect(typed).toBe(40);
      expect(paint.length).toBeGreaterThan(typed * 0.9);
    });
  }
});

test("a large paste into a document of about 15 000 words stays within the long-task limit", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const commits: { at: number; length: number }[] = [];
  const { editor, words } = await openLongDocument(page, commits);
  const before = await editor.locator(PARAGRAPHS_OR_PLACEHOLDERS).count();
  await startProbe(page);

  // A synthetic paste event carries its own clipboard data, so it does not depend on clipboard permissions in headless mode.
  const html = Array.from({ length: PASTED_PARAGRAPHS }, (_, p) =>
    `<p>${Array.from({ length: WORDS_PER_PARAGRAPH }, (_, w) => WORDS[(p * 5 + w) % WORDS.length]).join(" ")}.</p>`).join("");
  const start = await pageNow(page);
  await editor.evaluate((el, pasted) => {
    const data = new DataTransfer();
    data.setData("text/html", pasted);
    data.setData("text/plain", pasted.replace(/<[^>]+>/g, "\n"));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
  await expect.poll(() => editor.locator(PARAGRAPHS_OR_PLACEHOLDERS).count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(before + PASTED_PARAGRAPHS - 1);
  const shown = await pageNow(page);
  await expect.poll(() => commits.length, { timeout: 30_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(1500);

  const perf = await readProbe(page);
  const tasks = perf.longTasks.map((t) => t.duration);
  const result = {
    measuredAt: new Date().toISOString(),
    document: { words, paragraphs: PARAGRAPHS },
    paste: { paragraphs: PASTED_PARAGRAPHS, words: PASTED_PARAGRAPHS * WORDS_PER_PARAGRAPH },
    pasteToDomMs: Math.round(shown - start),
    longTasksMs: stats(tasks),
    longTasksTotalMs: Math.round(tasks.reduce((a, b) => a + b, 0)),
    commits: commits.length,
  };
  testInfo.annotations.push({ type: "perf", description: `paste -> DOM ms (informational): ${result.pasteToDomMs}` });
  await report(testInfo, "paste-latency.json", result, [["long tasks paste ms", result.longTasksMs]]);

  expect(Math.max(0, ...tasks)).toBeLessThan(LIMIT_LONG_TASK_PASTE_MS);
});

test("inserting an image into a document of about 15 000 words stays within the long-task limit", async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const commits: { at: number; length: number }[] = [];
  const { editor, words } = await openLongDocument(page, commits);
  // An invented 1200 x 800 picture drawn in the page, so that decoding and drawing it costs what a photo-sized image does.
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 800;
    const g = canvas.getContext("2d")!;
    const fill = g.createLinearGradient(0, 0, 1200, 800);
    fill.addColorStop(0, "#5b7f4a");
    fill.addColorStop(1, "#c9b37e");
    g.fillStyle = fill;
    g.fillRect(0, 0, 1200, 800);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `hsl(${(i * 37) % 360} 40% 50% / 0.5)`;
      g.fillRect((i * 97) % 1200, (i * 53) % 800, 40, 30);
    }
    return canvas.toDataURL("image/png").split(",")[1]!;
  }), "base64");
  await startProbe(page);

  // The picker opens "Umetni sliku"; the measured part starts where the picture is really put in.
  await page.locator("[data-image-picker]").setInputFiles({ name: "izmisljena-slika.png", mimeType: "image/png", buffer: png });
  const insert = page.getByRole("dialog", { name: "Umetni sliku" }).getByRole("button", { name: "Umetni", exact: true });
  await expect(insert).toBeVisible();
  const start = await pageNow(page);
  await insert.click();
  await expect(editor.locator("figure[data-image]")).toHaveCount(1, { timeout: 30_000 });
  const shown = await pageNow(page);
  await expect(page.locator("[data-image-message]")).toHaveText("Slika je umetnuta.");
  // Long enough for the 400 ms debounce flush and the picture's decode and draw; the commit count is reported, not awaited.
  await page.waitForTimeout(2500);

  const perf = await readProbe(page);
  const tasks = perf.longTasks.map((t) => t.duration);
  const result = {
    measuredAt: new Date().toISOString(),
    document: { words, paragraphs: PARAGRAPHS },
    image: { width: 1200, height: 800, bytes: png.length },
    pickToDomMs: Math.round(shown - start),
    longTasksMs: stats(tasks),
    longTasksTotalMs: Math.round(tasks.reduce((a, b) => a + b, 0)),
    commits: commits.length,
  };
  testInfo.annotations.push({ type: "perf", description: `image pick -> DOM ms (informational): ${result.pickToDomMs}` });
  await report(testInfo, "image-latency.json", result, [["long tasks image ms", result.longTasksMs]]);

  expect(Math.max(0, ...tasks)).toBeLessThan(LIMIT_LONG_TASK_IMAGE_MS);
});
