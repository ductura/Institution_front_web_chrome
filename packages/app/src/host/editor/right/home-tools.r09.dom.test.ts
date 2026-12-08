// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reviewDocOf, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { HOME_STEPS, useHomeTools } from "./home-tools";
import { HomeRow, HomeTools } from "./HomeTools";
import { chapterAt, chapterScope, WHOLE } from "./pregled-model";
import { useSettledValue } from "./use-settled-value";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * PERF-7-ISPRAVAK R09: the first screen of Pregled on a work of about 14.500 words, measured as tasks of the main
 * thread (first mount, a change of scope, typing). A measurement, not a gate: it runs only with R09=1 and prints.
 */
const WORDS = ["uzorak", "ispitanik", "rezultat", "metoda", "analiza", "podatak", "skupina", "mjerenje", "razlika", "učinak"];
function longDoc(seed: number): ReviewDoc {
  const blocks: Parameters<typeof reviewDocOf>[0][number][] = [];
  let w = seed;
  for (let c = 0; c < 20; c++) {
    blocks.push({ kind: "heading", level: 1, text: `Poglavlje ${c + 1}`, id: `h${c}` });
    for (let p = 0; p < 15; p++) {
      const words: string[] = [];
      for (let i = 0; i < 39; i++) words.push(WORDS[(w++ * 7) % WORDS.length]!);
      blocks.push({ kind: "paragraph", text: `Rad počinje ovdje. ${words.join(" ")}. U 2019. bilo je ${p + 10} % ispitanika.` });
    }
  }
  return reviewDocOf(blocks);
}

function words(doc: ReviewDoc): number {
  return doc.blocks.reduce((n, b) => n + b.text.split(/\s+/).filter(Boolean).length, 0);
}

describe.runIf(process.env.R09 === "1")("R09 the first screen of Pregled on 14.500 words", () => {
  let root: Root | undefined;
  // Only the timers are fake: `performance.now` stays real, so the tasks are measured in real time.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; vi.useRealTimers(); });

  /**
   * The first screen as it was before PERF-7-ISPRAVAK (the live scope over the rested text), with the same rows, so the
   * two are measured on the same DOM.
   */
  function Before({ doc, from, wholeWork, onOpen }: Parameters<typeof HomeTools>[0]) {
    const here = chapterAt(doc, from);
    const scope = wholeWork || here < 0 ? WHOLE : chapterScope(here);
    const rows = useHomeTools(HOME_STEPS, useSettledValue(doc, 500), scope).rows;
    return h("div", null, h("ul", null, rows.map(([id, n]) => h(HomeRow, { key: id, id, n, onOpen }))));
  }
  const VARIANTS = { before: Before, after: HomeTools } as const;

  const render = (variant: keyof typeof VARIANTS, doc: ReviewDoc, wholeWork: boolean) => {
    root ??= createRoot(document.createElement("div"));
    root.render(h(VARIANTS[variant], { doc, from: doc.chapters[3]!.pos + 1, wholeWork, documentId: "rad-1", restMs: 500, onOpen: () => {} }));
  };

  /** Times one task: the act that renders or runs the next timer. */
  const task = (run: () => void) => { const t0 = performance.now(); act(run); return performance.now() - t0; };
  const drain = () => { const tasks: number[] = []; while (vi.getTimerCount() > 0) tasks.push(task(() => { vi.advanceTimersToNextTimer(); })); return tasks; };
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const line = (name: string, tasks: number[]) => `  ${name}: tasks ${tasks.length}, max ${Math.max(0, ...tasks).toFixed(1)} ms, sum ${sum(tasks).toFixed(1)} ms`;

  function measure(variant: keyof typeof VARIANTS, doc: ReviewDoc): string[] {
    const out: string[] = [variant];
    out.push(line("first mount", [task(() => render(variant, doc, true)), ...drain()]));
    out.push(line("scope change (whole → chapter 4)", [task(() => render(variant, doc, false)), ...drain()]));
    const typing: number[] = [];
    for (let i = 0; i < 10; i++) {
      const live = longDoc(i + 2);
      typing.push(task(() => render(variant, live, false)));
      typing.push(task(() => { vi.advanceTimersByTime(80); }));
    }
    out.push(line("typing (10 keys, 80 ms apart)", typing));
    out.push(line("after typing (rest and read)", drain()));
    act(() => root?.unmount());
    root = undefined;
    return out;
  }

  it("measures first mount, a change of scope and typing, before and after", () => {
    const doc = longDoc(0);
    expect(words(doc)).toBeGreaterThan(14_000);
    const out: string[] = [`words ${words(doc)}`];
    // Warm the analyses once, so the first mount is not the cost of compiling them.
    measure("before", longDoc(1));
    measure("after", longDoc(1));
    for (let round = 0; round < 3; round++) out.push(...measure("before", doc), ...measure("after", doc));
    console.log(["R09", ...out].join("\n"));
  });
});
