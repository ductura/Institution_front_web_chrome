// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { currentSheet, rememberPlace, returnOffset, sheetOffset, sheetStops, readingAreas, workParts } from "./page-jump";

function gap(label: string, attrs = "") {
  return `<div class="ductura-page-gap" ${attrs}><span class="ductura-page-gap__f"><b>${label}</b></span><span class="ductura-page-gap__h"></span></div>`;
}

function documentWithPages(html: string) {
  const article = document.createElement("article");
  article.dataset.pages = "a4";
  article.innerHTML = html;
  return article;
}

describe("page jump", () => {
  it("uses the displayed labels, including generated pages, unnumbered sheets and an inline break", () => {
    const article = documentWithPages(
      `<div data-paged-cover>${gap("")}</div><nav data-sheet-toc></nav>${gap("I")}` +
      `<div>Sažetak${gap("II")}Uvod${gap("1", "data-inline")}Tekst</div>${gap("2", "data-end")}`,
    );
    const sheets = sheetStops(article);
    expect(sheets.map(({ kind, label }) => [kind, label])).toEqual([
      ["cover", ""], ["contents", "I"], ["body", "II"], ["body", "1"], ["body", "2"],
    ]);
    expect(sheets[3]?.start).toBe(article.querySelectorAll(".ductura-page-gap__h")[2]);
    expect(sheets[4]?.start).toBe(article.querySelector("[data-inline] .ductura-page-gap__h"));
    expect(new Set(sheets.map((s) => s.key)).size).toBe(5);
  });

  it("distinguishes hidden numbers and never guesses during reflow or continuous writing", () => {
    const article = documentWithPages(gap("") + gap(""));
    expect(sheetStops(article)).toEqual([]);
    article.insertAdjacentHTML("beforeend", gap("1", "data-end"));
    expect(sheetStops(article).map((s) => s.key)).toEqual(["body-1", "body-2", "label-1"]);
    delete article.dataset.pages;
    expect(sheetStops(article)).toEqual([]);
    expect(currentSheet([], 0)).toBeUndefined();
  });

  it("finds the visible sheet without measuring all 120 pages and respects CSS zoom", () => {
    const stage = document.createElement("main");
    const article = documentWithPages(Array.from({ length: 120 }, (_, i) =>
      gap(String(i + 1), i === 119 ? "data-end" : "")).join(""));
    stage.append(article);
    const sheets = sheetStops(article);
    let measured = 0;
    sheets.forEach(({ start }, i) => {
      vi.spyOn(start, "getBoundingClientRect").mockImplementation(() => {
        measured++;
        return new DOMRect(0, i * 900 - 45_000, 500, 60);
      });
    });
    expect(currentSheet(sheets, 100)?.index).toBe(51);
    expect(measured).toBeLessThan(9);
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 60, 700, 900));
    stage.scrollTop = 30_040;
    expect(sheetOffset(stage, sheets[51]!, 1.5)).toBe(30_600);
    expect(sheetOffset(stage, sheets[0]!, 1.5)).toBe(0);
  });
});

it("returns to the same part of a sheet after zoom and rotation and rejects a missing destination", () => {
  const stage = document.createElement("main");
  const article = documentWithPages(gap("1") + gap("2") + gap("3", "data-end"));
  stage.append(article);
  const pages = sheetStops(article);
  let size = 800;
  stage.scrollTop = 1000;
  vi.spyOn(stage, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 40, 390, 600));
  pages.forEach(({ start }, i) => {
    vi.spyOn(start, "getBoundingClientRect").mockImplementation(() =>
      new DOMRect(0, 40 + (size * i - stage.scrollTop) * 1.5, 390, 30));
  });
  const place = rememberPlace(stage, pages, 1.5);
  expect(place?.fraction).toBe(0.25);
  size = 1200;
  stage.scrollTop = 2400;
  expect(returnOffset(stage, pages, 1.5, place)).toBe(1500);
  expect(returnOffset(stage, pages.slice(2), 1.5, place)).toBeNull();
  expect(returnOffset(stage, [...pages, pages[1]!], 1.5, place)).toBeNull();
  expect(returnOffset(document.createElement("main"), pages, 1.5, place)).toBeNull();
});

describe("work parts", () => {
  it("finds the introduction in the work, independently of generated content, page numbers and nested headings", () => {
    const article = documentWithPages(
      '<div data-paged-cover><div>Naslovnica</div></div><nav data-sheet-toc><h2>Uvod</h2></nav>' +
      '<div data-body><section><h2>Uvod</h2></section><h2>Uvod u statistiku</h2><h3>Uvod</h3>' +
      '<h2 id="start"><b>1.</b> Uvod i svrha rada</h2></div><div data-sheet-footnotes></div><section data-sheet-bibliography></section>',
    );
    const parts = workParts(article, article.querySelector<HTMLElement>("[data-body]")!);
    expect([...parts.keys()]).toEqual(["cover", "contents", "intro", "notes", "literature"]);
    expect(parts.get("intro")?.id).toBe("start");
  });

  it("omits missing and hidden parts and rechecks the live sheet before a jump", () => {
    const article = documentWithPages('<div data-paged-cover></div><div data-body><h1>Introduction</h1></div><div hidden data-sheet-footnotes></div>');
    const body = article.querySelector<HTMLElement>("[data-body]")!;
    expect([...workParts(article, body).keys()]).toEqual(["intro"]);
    body.replaceChildren();
    expect([...workParts(article, body).keys()]).toEqual(["body"]);
    expect(workParts(article, document.createElement("section")).size).toBe(0);
  });

  it("supports returning in continuous view without a fabricated printed page or a stale jump during repagination", () => {
    const article = documentWithPages("<p>Tekst</p>");
    const stage = document.createElement("main");
    stage.append(article);
    expect(readingAreas(article, [])).toEqual([]);
    delete article.dataset.pages;
    expect(sheetStops(article)).toEqual([]);
    Object.defineProperty(stage, "scrollHeight", { value: 3000 });
    vi.spyOn(article, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, -stage.scrollTop, 390, 3000));
    stage.scrollTop = 850;
    const saved = rememberPlace(stage, readingAreas(article, []), 1);
    stage.scrollTop = 1800;
    expect(returnOffset(stage, readingAreas(article, []), 1, saved)).toBeCloseTo(850);
    article.dataset.pages = "a4";
    expect(returnOffset(stage, readingAreas(article, []), 1, saved)).toBeNull();
  });
});
