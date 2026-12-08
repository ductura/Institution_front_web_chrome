// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reviewDocOf, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { HOME_STEPS, homeToolsAtOnce, useHomeTools, type HomeStep } from "./home-tools";
import { WHOLE, type PregledScope } from "./pregled-model";
import { consistency, numbersWithoutSource, quotations, repeatedWords, sentenceStarts } from "./pregled-tools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// PERF-7: invented text only.
const DOC = reviewDocOf([
  { kind: "heading", level: 1, text: "Uvod", id: "h1" },
  { kind: "paragraph", text: "Rad počinje ovdje. Rad počinje opet. Rad počinje treći put. U 2019. bilo je 45 % ispitanika." },
  { kind: "paragraph", text: "E-mail i email su dva oblika. Uzorak je uzorak, a uzorak je mali. Uzorak se ponavlja u uzorku." },
  { kind: "quote", text: "Ovo je dugi navod koji ide dalje i dalje, riječ za riječju, sve dok ne postane dovoljno dug da ga alat izdvoji kao dugi navod u radu koji se pregledava, s još nekoliko riječi na kraju da bude siguran." },
  { kind: "heading", level: 1, text: "Kraj", id: "h2" },
  { kind: "paragraph", text: "Kraj rada. Kraj je kratak." },
]);

/** The rows exactly as the first screen of Pregled built them before PERF-7, in one memo. */
function before(doc: ReviewDoc, scope: PregledScope) {
  const q = quotations(doc, scope);
  const rows: Array<[string, number]> = [
    ["ponavljanja", sentenceStarts(doc, scope).length + repeatedWords(doc, scope).length],
    ["dosljednost", consistency(doc, scope).mixed.length],
    ["brojke", numbersWithoutSource(doc, scope).length],
    ["navodi", q.long.length],
  ];
  return rows.sort((x, y) => y[1] - x[1]);
}

describe("PERF-7 the first screen of Pregled, one count per task", () => {
  it("gives the same rows as the single memo before it, for the whole work and for each chapter", () => {
    for (const scope of [WHOLE, { kind: "chapter", index: 0 }, { kind: "chapter", index: 1 }] as PregledScope[]) {
      expect(homeToolsAtOnce(HOME_STEPS, DOC, scope)).toEqual(before(DOC, scope));
    }
    expect(before(DOC, WHOLE).some(([, n]) => n > 0)).toBe(true);
  });

  describe("useHomeTools", () => {
    let root: Root | undefined;
    let seen: Array<Array<[string, number]>> = [];
    beforeEach(() => { vi.useFakeTimers(); seen = []; });
    afterEach(() => { act(() => root?.unmount()); root = undefined; vi.useRealTimers(); });

    const ran: string[] = [];
    const steps: HomeStep<string, string, number>[] = [
      ["a", (doc, scope) => { ran.push(`a:${doc}`); return doc.length * scope; }],
      ["b", (doc) => { ran.push(`b:${doc}`); return doc === "xx" ? 5 : 0; }],
      ["a", (doc) => { ran.push(`a2:${doc}`); return doc.length; }],
    ];
    function Probe({ doc, scope }: { doc: string; scope: number }) { seen.push(useHomeTools(steps, doc, scope).rows); return null; }
    const render = (doc: string, scope = 1) => act(() => { root ??= createRoot(document.createElement("div")); root.render(h(Probe, { doc, scope })); });

    it("reads the first document at once, then each later one a step per task, showing it only when every step is done", () => {
      ran.length = 0;
      render("x");
      expect(seen.at(-1)).toEqual([["a", 2], ["b", 0]]);
      ran.length = 0;
      render("xx");
      expect(ran).toEqual([]);
      act(() => { vi.advanceTimersToNextTimer(); });
      expect(ran).toEqual(["a:xx"]);
      expect(seen.at(-1)).toEqual([["a", 2], ["b", 0]]);
      act(() => { vi.advanceTimersToNextTimer(); });
      expect(ran).toEqual(["a:xx", "b:xx"]);
      act(() => { vi.runAllTimers(); });
      expect(ran).toEqual(["a:xx", "b:xx", "a2:xx"]);
      expect(seen.at(-1)).toEqual([["b", 5], ["a", 4]]);
    });

    it("drops an unfinished read when the document changes again, and never shows a mix of two", () => {
      render("x");
      render("xx");
      act(() => { vi.advanceTimersToNextTimer(); });
      ran.length = 0;
      render("xxx", 2);
      act(() => { vi.runAllTimers(); });
      expect(ran).toEqual(["a:xxx", "b:xxx", "a2:xxx"]);
      expect(seen.at(-1)).toEqual([["a", 9], ["b", 0]]);
      expect(seen.some((rows) => JSON.stringify(rows) === JSON.stringify([["b", 5], ["a", 4]]))).toBe(false);
    });
  });
});
