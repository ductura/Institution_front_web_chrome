// @vitest-environment jsdom
// Two saved versions of a work, read from their documents and drawn on one sheet, as the work's history shows them.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { mergeVersions } from "./merge-versions";
import { savedWork } from "./saved-work";
import { WorkPaper } from "./WorkPaper";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const id = (n: number) => `cccccccc-cccc-4ccc-8ccc-00000000000${n}`;
type Block = { type: string; id: string; level?: number; children: unknown[] };
const words = (text: string) => ({ type: "text", text, marks: [] });
const heading = (n: number, text: string): Block => ({ type: "heading", id: id(n), level: 1, children: [words(text)] });
const paragraph = (n: number, ...children: unknown[]): Block => ({ type: "paragraph", id: id(n), children });
const saved = (nodes: Block[]) => savedWork(JSON.stringify({ schemaVersion: 1, nodes }))!;

function draw(props: Parameters<typeof WorkPaper>[0]): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(WorkPaper, props)));
  return host.querySelector<HTMLElement>('[role="document"]')!;
}

const BEFORE = [heading(1, "Uvod"), heading(2, "Staro poglavlje"), heading(3, "Metode"), paragraph(4, words("Okupljaju susjede i grad."))];
const AFTER = [heading(1, "Uvod"), heading(3, "Metode"), paragraph(4, words("Okupljaju stanovnike i grad."))];

it("draws one saved version without any mark", () => {
  const { nodes, sources } = saved(AFTER);
  const sheet = draw({ label: "Verzija 3", work: { nodes }, sources });
  expect(sheet.getAttribute("aria-label")).toBe("Verzija 3");
  expect([...sheet.querySelectorAll("[data-node-id]")].map((block) => block.textContent)).toEqual(["Uvod", "Metode", "Okupljaju stanovnike i grad."]);
  expect(sheet.querySelector("ins, del")).toBeNull();
});

it("marks what was added and removed, and a removed chapter takes no number from the ones that stand", () => {
  const sheet = draw({ label: "Usporedba", work: mergeVersions(saved(BEFORE).nodes, saved(AFTER).nodes) });
  expect([...sheet.querySelectorAll("del")].map((mark) => mark.textContent)).toEqual(["Staro poglavlje", "susjede"]);
  expect([...sheet.querySelectorAll("ins")].map((mark) => mark.textContent)).toEqual(["stanovnike"]);
  expect([...sheet.querySelectorAll("h1")].map((chapter) => chapter.getAttribute("data-chapter-number"))).toEqual(["1", null, "2"]);
});

it("strikes a removed note with its words and numbers only the notes that stand", () => {
  const note = (text: string) => ({ type: "footnote", text });
  const v3 = (...children: unknown[]) => savedWork(JSON.stringify({ schemaVersion: 3, sources: [], nodes: [paragraph(4, ...children)] }))!.nodes;
  const sheet = draw({ label: "Usporedba", work: mergeVersions(v3(words("Prvo"), note("Stara bilješka."), words(" i drugo"), note("Ostaje.")), v3(words("Prvo i drugo"), note("Ostaje."))) });
  expect([...sheet.querySelectorAll("del")].map((mark) => mark.textContent)).toEqual([expect.stringContaining("Stara bilješka.")]);
  expect([...sheet.querySelectorAll('[data-node-id] sup[data-atom="footnote"]')].map((number) => number.textContent)).toEqual(["1"]);
  expect(sheet.querySelector("[data-sheet-footnotes]")?.textContent).toBe("1 Ostaje.");
});

it("answers null for a document it cannot read", () => {
  expect(savedWork("nije zapis")).toBeNull();
  expect(savedWork('{"schemaVersion":99}')).toBeNull();
});
