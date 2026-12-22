import { isIntro } from "@/components/editor/pages/page-label";

export type Part = "cover" | "contents" | "intro" | "body" | "notes" | "literature";

/** Only look inside the open sheet. The cover host exists even when its cover is absent.
 * Count chapter headings, not links from the generated contents or text in a table. */
export function workParts(article: HTMLElement, body: HTMLElement): Map<Part, HTMLElement> {
  const parts = new Map<Part, HTMLElement>();
  if (!article.contains(body)) return parts;
  const add = (part: Part, element: HTMLElement | null) => {
    if (element && !element.closest("[hidden]")) parts.set(part, element);
  };
  const cover = article.querySelector<HTMLElement>("[data-paged-cover]");
  if (cover?.firstElementChild) add("cover", cover);
  add("contents", article.querySelector("[data-sheet-toc]"));
  const intro = Array.from(body.querySelectorAll<HTMLElement>(":scope > h1, :scope > h2"))
    .find((heading) => isIntro(heading.textContent ?? ""));
  if (intro) add("intro", intro);
  else add("body", body);
  add("notes", article.querySelector("[data-sheet-footnotes]"));
  add("literature", article.querySelector("[data-sheet-bibliography]"));
  return parts;
}

/** Continuous writing has no numbered pages. Treat it as one reading area only
 * for returning to the earlier place, without inventing a visible page number. */
export function readingAreas(article: HTMLElement, pages: Sheet[]): Sheet[] {
  return pages.length || article.hasAttribute("data-pages") ? pages
    : [{ start: article, kind: "body", index: 1, key: "continuous", label: "" }];
}

/** Measured editor sheets, including generated front matter. The footer on a gap
 * labels the preceding sheet. The head below it starts the following one. */
export type Sheet = {
  kind: "cover" | "contents" | "body";
  label: string;
  index: number;
  key: string;
  start: Element;
};

export function sheetStops(article: HTMLElement): Sheet[] {
  if (!article.hasAttribute("data-pages")) return [];
  const gaps = Array.from(article.querySelectorAll(".ductura-page-gap"));
  if (!gaps.at(-1)?.hasAttribute("data-end")) return [];
  const pages: Sheet[] = [];
  let start: Element = article;
  for (const gap of gaps) {
    const index = pages.length + 1;
    const label = gap.querySelector(".ductura-page-gap__f b")?.textContent?.trim() ?? "";
    const kind = gap.closest("[data-paged-cover]") ? "cover"
      : gap.previousElementSibling?.hasAttribute("data-sheet-toc") ? "contents" : "body";
    pages.push({ index, label, kind, key: label ? "label-" + label : kind + "-" + index, start });
    start = gap.querySelector(".ductura-page-gap__h") ?? gap;
  }
  return pages;
}

/** Find the sheet near the top of the reading area. No measurements while typing.
 * Only log2(n) rectangles are needed even in a long work. */
export function currentSheet(sheets: readonly Sheet[], line: number): Sheet | undefined {
  let left = 0;
  let right = sheets.length;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (sheets[mid]!.start.getBoundingClientRect().top <= line) left = mid + 1;
    else right = mid;
  }
  return sheets[Math.max(0, left - 1)];
}

export function sheetOffset(stage: HTMLElement, sheet: Pick<Sheet, "start">, zoom: number): number {
  const delta = sheet.start.getBoundingClientRect().top - stage.getBoundingClientRect().top;
  return Math.max(0, stage.scrollTop + delta / zoom);
}

/** A scroll offset alone points at another sheet after a change of scale. */
export type ReadingPlace = { stage: HTMLElement; key: string; fraction: number };

function sheetSpan(stage: HTMLElement, pages: readonly Sheet[], sheet: Sheet, zoom: number) {
  const next = pages[sheet.index];
  const start = sheet.start.getBoundingClientRect().top;
  const end = next ? next.start.getBoundingClientRect().top
    : stage.getBoundingClientRect().top + (stage.scrollHeight - stage.scrollTop) * zoom;
  return { start, height: end - start };
}

export function rememberPlace(stage: HTMLElement, pages: readonly Sheet[], zoom: number): ReadingPlace | null {
  const viewportTop = stage.getBoundingClientRect().top;
  const sheet = currentSheet(pages, viewportTop);
  if (!sheet) return null;
  const { start, height } = sheetSpan(stage, pages, sheet, zoom);
  if (!(height > 0)) return null;
  return { stage, key: sheet.key, fraction: (viewportTop - start) / height };
}

export function returnOffset(stage: HTMLElement, pages: readonly Sheet[], zoom: number, saved: ReadingPlace | null) {
  if (!saved || saved.stage !== stage) return null;
  const matches = pages.filter((page) => page.key === saved.key);
  const sheet = matches[0];
  if (!sheet || matches.length !== 1) return null;
  const { start, height } = sheetSpan(stage, pages, sheet, zoom);
  if (!(height > 0)) return null;
  const delta = start - stage.getBoundingClientRect().top + saved.fraction * height;
  return Math.max(0, stage.scrollTop + delta / zoom);
}
