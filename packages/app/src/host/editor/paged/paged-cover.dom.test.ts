// ED-133 (Codex P2 on #1312): the title page over the pages shows what a v4 work keeps for its cover
// (study, place, date), not the general values. Invented data.
import { describe, expect, it } from "vitest";

import { derivePageFormat } from "@/components/editor/pages/page-format";
import { reflowsOnPhone } from "./paged";
import { pagedCover, sheetLabels, zoomAnchor } from "./PagedSheet";

describe("reflowsOnPhone", () => {
  it("reflows the text without pages up to the phone width and keeps the pages above it", () => {
    expect(reflowsOnPhone(400)).toBe(true);
    expect(reflowsOnPhone(760)).toBe(true);
    expect(reflowsOnPhone(761)).toBe(false);
    expect(reflowsOnPhone(1440)).toBe(false);
    expect(reflowsOnPhone(0)).toBe(false);
  });
});

const sheet = (cover: Record<string, string> | null, v4 = true) => ({
  schema: { topNodeType: { spec: { attrs: v4 ? { cover: { default: null } } : {} } } },
  state: { doc: { attrs: v4 ? { cover } : {} } },
}) as unknown as Parameters<typeof pagedCover>[0];

const NOW = new Date(2026, 10, 30);
const WORK = { title: "Ogledni naslov", unit: "Ogledni fakultet" };

describe("pagedCover", () => {
  it("takes the kept study, place and date of a v4 work", () => {
    const c = pagedCover(sheet({ study: "Ogledni studij", place: "Split", date: "lipanj 2027." }), WORK, NOW);
    expect(c).toMatchObject({ study: "Ogledni studij", place: "Split", date: "lipanj 2027.", title: "Ogledni naslov", unit: "Ogledni fakultet" });
  });

  it("keeps the current month without assuming a city or university", () => {
    const c = pagedCover(sheet({ study: "Ogledni studij" }), WORK, NOW);
    expect(c).toMatchObject({ study: "Ogledni studij", place: "", university: "", unit: WORK.unit, date: "studeni 2026." });
  });

  it("uses the general values without a cover or on a sheet that cannot keep one", () => {
    const general = pagedCover(sheet(null), WORK, NOW);
    expect(general).toMatchObject({ study: "", place: "", university: "", unit: WORK.unit });
    expect(pagedCover(sheet(null), {}, NOW)).toMatchObject({ place: "", university: "", unit: "" });
    expect(pagedCover(sheet(null, false), WORK, NOW)).toEqual(general);
  });
});

describe("zoomAnchor", () => {
  function reading(focused = false) {
    const box = { top: 100, bottom: 700, left: 20, right: 620 };
    const port = { scrollTop: 300, currentCSSZoom: 1.5, getBoundingClientRect: () => box,
      scrollBy: ({ top, behavior }: { top: number; behavior: string }) => { if (behavior === "instant") port.scrollTop += top; } };
    const line = { caret: 140, middle: 400 };
    const selection = { head: 12, eq: (other: unknown): boolean => other === selection };
    const view = {
      state: { doc: {}, selection },
      composing: false,
      dom: { getBoundingClientRect: () => ({ top: -400, bottom: 4000, left: 60, right: 560 }) },
      hasFocus: () => focused,
      coordsAtPos: (pos: number) => {
        const top = pos === selection.head ? line.caret : line.middle;
        return { top, bottom: top + 20 };
      },
      posAtCoords: ({ top, left }: { top: number; left: number }) => top === 400 && left === 310 ? { pos: 120 } : null,
    };
    const capture = () => zoomAnchor(view as unknown as Parameters<typeof zoomAnchor>[0], port as unknown as HTMLElement);
    return { port, view, line, capture };
  }

  it("holds the visible caret under shell scaling, without changing the selection", () => {
    const { port, view, line, capture } = reading(true);
    const selection = view.state.selection;
    const restore = capture();
    line.caret += 90;
    restore?.();
    expect(port.scrollTop).toBe(360);
    expect(view.state.selection).toBe(selection);
  });

  it("holds the same reading line when the caret is outside the scrollport", () => {
    const { port, line, capture } = reading(true);
    line.caret = -100;
    const restore = capture();
    line.middle -= 45;
    restore?.();
    expect(port.scrollTop).toBe(270);
  });

  it("skips the start of the work, ongoing composition and stale positions", () => {
    const { port, view, line, capture } = reading();
    const restore = capture();
    line.middle += 90;
    view.state.doc = {};
    restore?.();
    expect(port.scrollTop).toBe(300);
    view.composing = true;
    expect(capture()).toBeUndefined();
    view.composing = false;
    port.scrollTop = 0;
    expect(capture()).toBeUndefined();
  });
});

describe("sheetLabels", () => {
  it("counts the hidden A4 cover on phones only if the faculty counts all pages", () => {
    const format = derivePageFormat({ facts: ["Sve se stranice numeriraju."] });
    expect(sheetLabels("a4", format, 2, undefined, true)).toEqual({ toc: 2, labels: [3, 4] });
    expect(sheetLabels("a4", format, 2, undefined, false)).toEqual({ toc: null, labels: [2, 3] });
    expect(sheetLabels("paper", format, 2, undefined, true)).toEqual({ toc: 1, labels: [2, 3] });
    expect(sheetLabels("a4", derivePageFormat(), 2, undefined, true)).toEqual({ toc: null, labels: [1, 2] });
    const intro = { ...format, numberStart: "intro" as const, romanFront: true };
    expect(sheetLabels("a4", intro, 3, 2, true)).toEqual({ toc: "I", labels: ["II", 1, 2] });
  });
});
