// @vitest-environment jsdom
// One paragraph of the replay's sheet: what the shown change took out stays readable, also when it took out everything.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { replayBlockWith } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";

import { drawnText, type KnownLines, measureBlocks } from "./pages";
import { SheetBlock } from "./SheetBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const paragraph = (text: string) => ({ id: "a", type: "paragraph", children: text === "" ? [] : [{ type: "text", text, marks: [] }] }) as unknown as DocumentNodeV3;

function mount(props: Partial<Parameters<typeof SheetBlock>[0]>): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(SheetBlock, { node: paragraph(""), focus: "on", edit: null, origins: null, pasteNow: false, sources: [], look: { caret: "caret", pasted: "pasted" }, ...props })));
  return host.querySelector<HTMLElement>('[data-node-id="a"]')!;
}

describe("bullet levels on the replay sheet", () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8] as const)("leaves the default marker at level %i to the sheet", level => {
    const item = { type: "bulletItem" as const, id: paragraph("").id, children: [] };
    const li = mount({ node: replayBlockWith(item, [], { ...item, level }) });
    expect(li.dataset.level).toBe(level ? String(level) : undefined);
    expect(li.style.listStyleType).toBe("");
  });

  it.each([["disc", "•"], ["circle", "◦"], ["square", "▪"], ["dash", "–"]] as const)(
    "retains an explicit %s marker regardless of level", (listStyle, marker) => {
      const item = { type: "bulletItem" as const, id: paragraph("").id, children: [] };
      const li = mount({ node: replayBlockWith(item, [], { ...item, level: 1, listStyle }) });
      expect(li.dataset.level).toBe("1");
      expect(li.style.listStyleType).toBe(`"${marker} "`);
    },
  );
});

describe("a paragraph of the replay's sheet", () => {
  it("shows the text a change removed when nothing is left in the paragraph, with the caret after it", () => {
    const p = mount({ edit: { start: 0, removed: "Cijela rečenica.", inserted: "" } });
    expect(p.querySelector("del")!.textContent).toBe("Cijela rečenica.");
    expect(p.querySelector("del + [aria-hidden=true]")!.className).toBe("caret");
    // Removed words are no text of the work as it stands.
    expect(p.querySelector("[data-replay-text]")).toBeNull();
  });

  it("stays empty when the shown change removed nothing from it", () => {
    expect(mount({}).childNodes).toHaveLength(0);
  });

  it("marks a paste as inserted text, the same way as every other kind", () => {
    const p = mount({ node: paragraph("Citat."), edit: { start: 0, removed: "", inserted: "Citat." }, origins: Array<"pasted">(6).fill("pasted"), pasteNow: true });
    expect(p.querySelector("ins")!.textContent).toBe("Citat.");
    expect(p.querySelector("ins")!.className).toBe("pasted");
  });

  it("ends a page between two pieces, so no page number is read as text of the work", () => {
    const p = mount({ node: paragraph("prva druga treća"), cuts: [{ at: 5, label: 1, fill: 12 }, { at: 11, label: 2, fill: 0 }] });
    const gaps = [...p.querySelectorAll(".ductura-page-gap")];
    expect(gaps.map((gap) => gap.textContent)).toEqual(["1", "2"]);
    expect([...p.querySelectorAll("[data-replay-text]")].map((piece) => piece.textContent)).toEqual(["prva ", "druga ", "treća"]);
    expect(p.querySelector("[data-replay-text] .ductura-page-gap")).toBeNull();
    // Cutting the paragraph leaves its measured text as it was, so the next measurement finds the same places.
    expect(drawnText(p).text).toBe("prva druga treća");
  });

  it("ends a page inside a marked and highlighted text without losing a letter or a mark", () => {
    const node = { id: "a", type: "paragraph", children: [{ type: "text", text: "prva druga", marks: ["bold"] }] } as unknown as DocumentNodeV3;
    const p = mount({ node, highlights: [{ from: 3, to: 8, kind: "added" }] as never, cuts: [{ at: 5, label: null, fill: 0 }] });
    expect([...p.querySelectorAll("strong")].map((piece) => piece.textContent)).toEqual(["prva ", "druga"]);
    expect([...p.querySelectorAll("[data-diff]")].map((piece) => piece.textContent)).toEqual(["a ", "dru"]);
  });

  it("counts a note's number as one character of the drawn text", () => {
    const node = { id: "a", type: "paragraph", children: [{ type: "text", text: "ab", marks: [] }, { type: "footnote", id: "n", text: "Bilješka" }, { type: "text", text: "cd", marks: [] }] } as unknown as DocumentNodeV3;
    const p = mount({ node, noteNumbers: new Map([[1, 12]]), cuts: [{ at: 3, label: 4, fill: 0 }] });
    expect(drawnText(p).text).toBe("ab\uFFFCcd");
    expect(p.querySelector("sup")!.parentElement!.textContent).toContain("12");
    expect([...p.querySelectorAll("[data-replay-text]")].map((piece) => piece.textContent)).toEqual(["ab", "cd"]);
    expect(p.textContent).toBe("ab124cd");
  });

  it("draws a heading with the editor's element and number, read a level lower than the page's own title", () => {
    const node = { id: "a", type: "heading", level: 2, children: [{ type: "text", text: "Uvod", marks: [] }] } as unknown as DocumentNodeV3;
    const heading = mount({ node, chapter: "1" });
    expect([heading.tagName, heading.getAttribute("aria-level"), heading.dataset.chapterNumber]).toEqual(["H2", "3", "1"]);
  });
});

describe("the blocks the pages are cut between", () => {
  it("cuts only plain paragraphs between their lines, and knows headings, the introduction and a hand-set page break", () => {
    const body = document.body.appendChild(document.createElement("div"));
    body.innerHTML = '<h2>Uvod</h2><h3>Uvod</h3><p>Tekst</p><p data-list-item="">1. stavka</p><blockquote><p>Navod</p></blockquote><div data-rich="pageBreak"></div>';
    const blocks = measureBlocks([...body.querySelectorAll<HTMLElement>("h2, h3, p, div")], body);
    expect(blocks.map((b) => [Boolean(b.heading), Boolean(b.intro), Boolean(b.manual), "lines" in b])).toEqual([
      [true, true, false, false], [true, false, false, false], [false, false, false, true], [false, false, false, false], [false, false, false, false], [false, false, true, false],
    ]);
  });

  it("reads the lines of a paragraph again only when what it draws changed", () => {
    const body = document.body.appendChild(document.createElement("div"));
    body.innerHTML = "<p>Prvi</p><p>Drugi</p>";
    const doms = [...body.querySelectorAll<HTMLElement>("p")];
    const known: KnownLines = new WeakMap();
    // The test's document lays nothing out: no line has a box, only who is asked for one counts.
    const asked = new Set<string>();
    const read = vi.spyOn(document, "createRange").mockImplementation(() => {
      const range = new Range();
      range.getClientRects = () => { asked.add(range.startContainer.textContent ?? ""); return [] as unknown as DOMRectList; };
      return range;
    });
    const pass = () => { asked.clear(); for (const block of measureBlocks(doms, body, known)) (block.lines as () => unknown)(); return [...asked]; };
    expect([pass(), pass()]).toEqual([["Prvi", "Drugi"], []]);
    doms[1]!.textContent = "Drugi odlomak";
    expect([pass(), pass()]).toEqual([["Drugi odlomak"], []]);
    // A page's end drawn into the paragraph is no change of its words.
    doms[0]!.innerHTML = 'Pr<span class="ductura-page-gap"><b>2</b></span>vi';
    expect(pass()).toEqual([]);
    read.mockRestore();
  });

  it("marks the words of two versions as removed and inserted text, the new word set apart from the old one", () => {
    const p = mount({ node: paragraph("Okupljaju susjede stanovnike brzo."), highlights: [{ from: 10, to: 17, kind: "removed" }, { from: 18, to: 28, kind: "added" }] });
    expect([p.querySelector("del")!.textContent, p.querySelector("ins")!.textContent]).toEqual(["susjede", "stanovnike"]);
    expect(p.querySelector("ins")!.hasAttribute("data-apart")).toBe(false);
    act(() => root!.unmount());
    const q = mount({ node: paragraph("Okupljaju susjedestanovnike brzo."), highlights: [{ from: 10, to: 17, kind: "removed" }, { from: 17, to: 27, kind: "added" }] });
    expect(q.querySelector("ins")!.hasAttribute("data-apart")).toBe(true);
    expect(q.textContent).toBe("Okupljaju susjedestanovnike brzo.");
  });
});

it.each([0, 2, 4])("names the omitted place at offset %i without adding text to the work", at => {
  const omissionLabel = "Ovdje je izostavljen tekst.";
  const block = mount({ node: paragraph("Uvod"), look: { omissionLabel }, highlights: [{ from: at, to: at, kind: "removed" }] });
  expect(block.textContent).toBe("Uvod");
  expect(drawnText(block).text).toBe("Uvod");
  const marker = block.querySelector('[data-omission][role="img"]')!;
  expect(marker.getAttribute("aria-label")).toBe(omissionLabel);
  expect(marker.hasAttribute("aria-hidden")).toBe(false);
  expect(marker.previousSibling?.textContent ?? "").toBe("Uvod".slice(0, at));
  expect(marker.nextSibling?.textContent ?? "").toBe("Uvod".slice(at));
});

it("keeps an actual removal in a comparison readable as deleted text", () => {
  const block = mount({ node: paragraph("Uvod"), look: { omissionLabel: "Izostavljeno" }, highlights: [{ from: 0, to: 4, kind: "removed" }] });
  expect(block.querySelector("del")?.textContent).toBe("Uvod");
  expect(block.querySelector("[data-omission]")).toBeNull();
});

it("names omissions before, between and after the only remaining atoms without adding selectable words", () => {
  const node = { ...paragraph(""), children: [{ type: "footnote", text: "Bilješka" }, { type: "citation", sourceId: "s" }] } as unknown as DocumentNodeV3;
  const block = mount({ node, look: { omissionLabel: "Izostavljeno" }, noteNumbers: new Map([[0, 1]]),
    highlights: [0, 1, 2].map(atomBoundary => ({ from: 0, to: 0, kind: "removed" as const, atomBoundary })) });
  expect(Array.from(block.children, el => el.getAttribute("data-atom") ?? el.getAttribute("aria-label")))
    .toEqual(["Izostavljeno", "footnote", "Izostavljeno", "citation", "Izostavljeno"]);
  expect(block.querySelectorAll('[data-omission][role="img"]')).toHaveLength(3);
  expect(block.textContent).not.toContain("Izostavljeno");
});

it.each([["three", "three"], [undefined, null]] as const)("carries the chosen table lines (%s) to the sheet", (lineStyle, drawn) => {
  const node = { id: "a", type: "table", children: [], rows: [["Grad"], ["Primjerac"]], header: true, stripes: false, landscape: false, ...(lineStyle && { lineStyle }) } as unknown as DocumentNodeV3;
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(SheetBlock, { node: replayBlockWith(node, [], node as never), focus: "on", edit: null, origins: null, pasteNow: false, sources: [], look: { caret: "caret", pasted: "pasted" } })));
  expect(host.querySelector("table")!.getAttribute("data-lines")).toBe(drawn);
});
