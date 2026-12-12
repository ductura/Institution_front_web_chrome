import type { BrowserContext, Page } from '@playwright/test';

// CI-PERF-BUDZET: the measuring base of the speed budget on the real stack. It is kept apart from the
// test so that ED-LIVE-MJERENJE and LEKTA-PRAVOPIS-BRZINA measure with the same probes and the same
// statistics instead of a copy (docs/ci/perf-budzet.md). The probes are the ones of
// packages/app/e2e/editor-typing-latency.spec.ts (PERF-1): keydown -> the next frame after the DOM
// of the editor changed, and Event Timing of the key events. Only invented text.

/** The editor's paragraphs; far from the screen a long chapter draws a placeholder box per paragraph. */
export const PARAGRAPHS_OR_PLACEHOLDERS = 'p, .long-chapter-placeholder';
export const EDITOR = '.ProseMirror[contenteditable="true"]';

const WORDS = ('kompost otpad zemlja vlaga zrak crv sloj biljka ostatak kuhinja vrt toplina razgradnja mikroorganizam '
  + 'dušik ugljik miris poklopac kanta lišće trava ljuska sirovina tvar uzorak mjerenje razdoblje tjedan količina').split(' ');
export const WORDS_PER_PARAGRAPH = 30;
/** 500 paragraphs of 30 words: about 15 000 words, the size of the budget. */
export const PARAGRAPHS = 500;

/** Invented paragraphs of 30 words each (500 give 15 000 words); the last one carries `marker`. */
export function longParagraphs(count: number = PARAGRAPHS, marker = ''): string[] {
  return Array.from({ length: count }, (_, p) => {
    const text = Array.from({ length: WORDS_PER_PARAGRAPH }, (_, w) => WORDS[(p * 7 + w * 3) % WORDS.length]).join(' ');
    return p === count - 1 && marker ? `${text} ${marker}.` : `${text}.`;
  });
}

export type Stats = { count: number; p50: number; p95: number; max: number };

/** Nearest-rank quantiles, rounded to 0.1 ms; an empty list gives zeros (callers check `count`). */
export function stats(values: readonly number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0);
  const round = (n: number) => Math.round(n * 10) / 10;
  return { count: sorted.length, p50: round(at(0.5)), p95: round(at(0.95)), max: round(sorted[sorted.length - 1] ?? 0) };
}

/** The median of repeated measurements (an even count takes the mean of the middle two). */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of no values');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Before the page loads: records in `window.__perfOpen` the time (ms from the start of the navigation)
 * at which the editor first shows at least `paragraphs` paragraphs or placeholders, i.e. the work is open.
 */
export async function installOpenProbe(context: BrowserContext, paragraphs: number) {
  await context.addInitScript(({ selector, editor, paragraphs }) => {
    const w = window as unknown as { __perfOpen: number | null };
    w.__perfOpen = null;
    const check = () => {
      const pm = document.querySelector(editor);
      if (pm && pm.querySelectorAll(selector).length >= paragraphs) { w.__perfOpen = performance.now(); return; }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }, { selector: PARAGRAPHS_OR_PLACEHOLDERS, editor: EDITOR, paragraphs });
}

export const readOpen = (page: Page) => page.evaluate(() => (window as unknown as { __perfOpen: number | null }).__perfOpen);

/**
 * A deliberate slowdown, only for the proof that the budget gate fails (workflow_dispatch of sistem.yml):
 * every printable keydown busy-waits `inputMs` on the main thread and the answer of /api/v1/evidence/open
 * is held `openMs`. Zero changes nothing.
 */
export async function installSlowdown(context: BrowserContext, { inputMs, openMs }: { inputMs: number; openMs: number }) {
  if (inputMs > 0) {
    await context.addInitScript((ms) => {
      window.addEventListener('keydown', (e) => {
        if (e.key.length !== 1) return;
        const end = performance.now() + ms;
        while (performance.now() < end) { /* deliberate block */ }
      }, true);
    }, inputMs);
  }
  if (openMs > 0) {
    await context.route('**/api/v1/evidence/open', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, openMs));
      await route.continue();
    });
  }
}

export type InputProbe = {
  keys: { start: number; paint: number | null }[];
  events: { name: string; duration: number; processing: number }[];
};

/** Starts the input probes in the open editor: keydown -> next paint, and Event Timing of the key events. */
export async function startInputProbe(page: Page) {
  await page.evaluate((editor) => {
    const pm = document.querySelector(editor);
    if (!pm) throw new Error('editor not found');
    const keys: InputProbe['keys'] = [];
    const events: InputProbe['events'] = [];
    let waiting = false;
    const channel = new MessageChannel();
    // The message after the frame lands once the frame is drawn: the paint of every key still waiting.
    channel.port1.onmessage = () => {
      const now = performance.now();
      for (const key of keys) if (key.paint === null) key.paint = now;
      waiting = false;
    };
    new MutationObserver(() => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => channel.port2.postMessage(0));
    }).observe(pm, { childList: true, characterData: true, subtree: true });
    window.addEventListener('keydown', (e) => { if (e.key.length === 1) keys.push({ start: e.timeStamp, paint: null }); }, true);
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as PerformanceEventTiming[]) {
          if (['keydown', 'keypress', 'input'].includes(e.name)) events.push({ name: e.name, duration: e.duration, processing: e.processingEnd - e.processingStart });
        }
      }).observe({ type: 'event', durationThreshold: 16, buffered: false } as PerformanceObserverInit);
    } catch { /* Event Timing unsupported: the processing figure is then empty */ }
    (window as unknown as { __perfInput: InputProbe }).__perfInput = { keys, events };
  }, EDITOR);
}

export const readInputProbe = (page: Page) => page.evaluate(() => (window as unknown as { __perfInput: InputProbe }).__perfInput);

/** keydown -> paint of each typed character that was painted. */
export const keystrokeToPaint = (probe: InputProbe) => probe.keys.filter((k) => k.paint !== null).map((k) => k.paint! - k.start);

/**
 * The calibration of the runner (CI-PERF-BUDZET): the same CI job lands on runners whose speed differs
 * by about 1.5x (5 green runs: input p95 29 to 47 ms, open 1.5 to 2.2 s, each with a noise of at most
 * 10 % within the run). A fixed piece of main-thread work (sorting, text splitting, creating and laying
 * out paragraphs) is timed on an empty page of the same browser; its median of five rounds says how
 * fast this runner is. Measured times are scaled to a reference runner where it takes REFERENCE_MS.
 */
export const REFERENCE_MS = 100;

export async function calibrate(context: BrowserContext): Promise<number> {
  const page = await context.newPage();
  try {
    await page.setContent('<!doctype html><html><body></body></html>');
    return await page.evaluate(() => {
      const rounds: number[] = [];
      let sink = 0;
      for (let round = 0; round < 6; round++) {
        const start = performance.now();
        const numbers = Array.from({ length: 150_000 }, (_, i) => (i * 7919) % 100_003);
        numbers.sort((a, b) => a - b);
        sink += numbers[numbers.length >> 1]!;
        const text = Array.from({ length: 20_000 }, (_, i) => `riječ${i % 97}`).join(' ');
        sink += text.split(/\s+/u).length;
        const box = document.createElement('div');
        document.body.append(box);
        for (let i = 0; i < 1500; i++) {
          const p = document.createElement('p');
          p.textContent = `Izmišljeni odlomak ${i} ${text.slice(i, i + 120)}`;
          box.append(p);
        }
        sink += box.offsetHeight;
        box.remove();
        // The first round warms the JIT and is not counted.
        if (round > 0) rounds.push(performance.now() - start);
      }
      rounds.sort((a, b) => a - b);
      (window as unknown as { __sink: number }).__sink = sink;
      return rounds[rounds.length >> 1]!;
    });
  } finally {
    await page.close();
  }
}

/** A time measured on this runner, as it would be on the reference runner. */
export const normalised = (ms: number, calibrationMs: number) => Math.round((ms * REFERENCE_MS / calibrationMs) * 10) / 10;
