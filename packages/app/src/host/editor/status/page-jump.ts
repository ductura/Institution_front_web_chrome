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

export function sheetOffset(stage: HTMLElement, sheet: Sheet, zoom: number): number {
  const delta = sheet.start.getBoundingClientRect().top - stage.getBoundingClientRect().top;
  return Math.max(0, stage.scrollTop + delta / zoom);
}
