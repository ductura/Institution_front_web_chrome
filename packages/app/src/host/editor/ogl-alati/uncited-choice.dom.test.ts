// @vitest-environment jsdom
// ED-POB-106: the sources nothing cites, at the top of "Izvoz rada".
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { askedFor, UncitedChoice } from "./UncitedChoice";
import { oglAlatiHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

// Synthetic data only: invented authors, titles and publisher.
const book = (family: string) => ({ id: `s-${family}`, type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2021, title: `Knjiga ${family}`, place: "Zagreb", publisher: "Ogledna naklada" });
const editorWith = (...cited: string[]) => ({
  getJSON: () => ({ type: "doc", attrs: { sources: [book("Horvat"), book("Novak")] },
    content: [{ type: "paragraph", content: cited.map((family) => ({ type: "citation", attrs: { sourceId: `s-${family}` } })) }] }),
}) as unknown as Parameters<typeof UncitedChoice>[0]["editor"];

function show(editor: ReturnType<typeof editorWith>) {
  const offered: (readonly string[])[] = [];
  const onOffered = (ids: readonly string[]) => { offered.push(ids); };
  function Harness() {
    const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
    return createElement(UncitedChoice, { editor, chosen, onChosen: setChosen, onOffered });
  }
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(createElement(Harness)));
  return offered;
}
const boxes = () => [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];

describe("the uncited sources in the export window", () => {
  it("lists only those no citation points at, none ticked", () => {
    const offered = show(editorWith("Novak"));
    expect(boxes()).toHaveLength(1);
    expect(boxes()[0]!.checked).toBe(false);
    expect(boxes()[0]!.closest("label")!.textContent).toContain("Horvat, Ana (2021)");
    expect(offered.at(-1)).toEqual(["s-Horvat"]);
    act(() => boxes()[0]!.click());
    expect(boxes()[0]!.checked).toBe(true);
  });

  it("is not there when every source is cited", () => {
    const offered = show(editorWith("Novak", "Horvat"));
    expect(document.body.textContent).not.toContain(oglAlatiHr.export.uncited.title);
    expect(offered.at(-1)).toEqual([]);
  });
});

describe("more than 100 sources", () => {
  it("says so once a part of them larger than 100 is ticked, and not when all are", () => {
    const many = Array.from({ length: 102 }, (_, i) => book(`Autor${i}`));
    show({ getJSON: () => ({ type: "doc", attrs: { sources: many }, content: [{ type: "paragraph" }] }) } as unknown as ReturnType<typeof editorWith>);
    const alert = () => document.querySelector('[role="alert"]')?.textContent;
    act(() => { for (const box of boxes().slice(0, 101)) box.click(); });
    expect(alert()).toBe(oglAlatiHr.export.uncited.tooMany);
    act(() => boxes()[101]!.click());
    expect(alert()).toBeUndefined();
  });
});

describe("askedFor", () => {
  const offered = Array.from({ length: 102 }, (_, i) => `id-${i}`);
  it("asks nothing when nothing is ticked, ids for some and \"all\" for all", () => {
    expect(askedFor(offered, new Set())).toEqual({ count: 0, query: undefined, tooMany: false });
    expect(askedFor(offered, new Set(["id-2", "id-1", "gone"]))).toEqual({ count: 2, query: "id-1,id-2", tooMany: false });
    expect(askedFor(offered, new Set(offered))).toEqual({ count: 102, query: "all", tooMany: false });
  });
  it("takes at most 100 ids", () => {
    expect(askedFor(offered, new Set(offered.slice(0, 100))).tooMany).toBe(false);
    expect(askedFor(offered, new Set(offered.slice(0, 101))).tooMany).toBe(true);
  });
  it("says how many go in, in Croatian", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 21, 22].map(oglAlatiHr.export.uncited.added)).toEqual(
      ["Bez dodatnih izvora", "S 1 dodatnim izvorom", "S 2 dodatna izvora", "S 4 dodatna izvora", "S 5 dodatnih izvora",
        "S 11 dodatnih izvora", "S 12 dodatnih izvora", "S 21 dodatnim izvorom", "S 22 dodatna izvora"]);
  });
});
