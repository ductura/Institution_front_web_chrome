// LM-N9-WEB: the draft of the slides from a work's structure. Invented texts only.
import { describe, expect, it } from "vitest";

import { validateSlidesDocument } from "../../../../../editor-core/src/slides/index.ts";
import type { DefenseNode } from "../mentor/defense-model";

import { defenseSlidesHr as t } from "./messages.hr";
import { slidesDraftOf, slidesOutline } from "./model";

type Line = [level: number, text: string];
/** Level 0 is a paragraph, any other level a heading. */
const docOf = (lines: Line[]): DefenseNode => {
  const nodes = lines.map(([level, text]) => ({ type: { name: level === 0 ? "paragraph" : "heading" }, attrs: { level }, textContent: text }) as unknown as DefenseNode);
  return { content: { size: 0 }, forEach: (fn: (n: DefenseNode) => void) => nodes.forEach(fn), textBetween: () => lines.map(([, x]) => x).join(" ") } as unknown as DefenseNode;
};
let n = 0;
const newId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const titles = (draft: ReturnType<typeof slidesDraftOf>) => draft.document.slides.map((s) => (s.blocks[0] as { text: string }).text);

describe("slidesDraftOf", () => {
  it("makes a valid slides document from chapters and subheadings, without front matter and sources", () => {
    const draft = slidesDraftOf(docOf([
      [1, "Ogledni vrtovi"], [2, "Sažetak"], [3, "Nevidljivo"], [2, "1. Uvod"], [0, "Rad opisuje vrtove. Druga rečenica."],
      [2, ""], [3, "Bez poglavlja"], [2, "2. Rezultati"], [3, "Voda"], [3, "Tlo"], [0, "Potvrđujemo H1."], [2, "3. Literatura"], [3, "Mrežni izvori"],
    ]), "Što zadržava vodu?", newId);
    expect(validateSlidesDocument(draft.document).ok).toBe(true);
    expect(titles(draft)).toEqual(["Ogledni vrtovi", t.agenda, "1. Uvod", "2. Rezultati", t.hypotheses, t.limits, t.thanks]);
    expect(slidesOutline(draft.document)).toContain("Ogledni vrtovi\n\tŠto zadržava vodu?\n");
    expect(slidesOutline(draft.document)).toContain("1. Uvod\n\tRad opisuje vrtove.\n2. Rezultati\n\tVoda\n\tTlo\n");
    expect(draft.document.slides[3]?.notes).toBe("Potvrđujemo H1.");
    expect(draft).toMatchObject({ shortened: 0, omitted: 0 });
  });

  it("keeps a chapter whose title only starts like a skipped part", () => {
    const draft = slidesDraftOf(docOf([[2, "Izvori onečišćenja"], [2, "Sadržaj vode u tlu"], [2, "Izvori"]]), "", newId);
    expect(titles(draft)).toEqual([t.noTitle, t.agenda, "Izvori onečišćenja", "Sadržaj vode u tlu", t.limits, t.thanks]);
  });

  it("gives only the frame for an empty work", () => {
    const draft = slidesDraftOf(docOf([]), "", newId);
    expect(titles(draft)).toEqual([t.noTitle, t.limits, t.thanks]);
  });

  it("marks and counts what it shortens, cleans forbidden characters and continues long lists", () => {
    const subs: Line[] = Array.from({ length: 21 }, (_, i) => [3, `Dio ${i + 1}`]);
    const draft = slidesDraftOf(docOf([[1, `Vrt\u0000 ${"dugačak ".repeat(40)}`], [2, "Uvod"], ...subs]), "", newId);
    expect(draft.shortened).toBe(1);
    expect(titles(draft)[0]).toMatch(/^Vrt dugačak .*…$/u);
    expect([...titles(draft)[0]!].length).toBeLessThanOrEqual(200);
    expect(titles(draft)).toContain(t.continued.replace("{title}", "Uvod"));
    expect(slidesOutline(draft.document)).toContain("\tDio 21");
  });

  it("counts the slides beyond the largest allowed number and keeps the closing ones", () => {
    const many: Line[] = Array.from({ length: 120 }, (_, i) => [2, `Poglavlje ${i + 1}`]);
    const draft = slidesDraftOf(docOf(many), "", newId);
    expect(draft.document.slides).toHaveLength(100);
    expect(draft.omitted).toBeGreaterThan(0);
    expect(titles(draft).at(-1)).toBe(t.thanks);
  });
});
