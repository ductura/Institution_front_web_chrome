// ED-30 (P2-1a): the toolbar folds by width. While its tools take more than one row, the least needed tool still
// on the bar goes to "Više" (the prototype's fit(), weights TL[id][3] in toolbar2.js); the paragraph style never goes.

/** How much a tool is needed on the bar: the lower, the sooner it goes to "Više". */
export const FIT_WEIGHT: Readonly<Record<string, number>> = {
  redo: 20, numberedList: 23, quote: 24, bulletList: 25, underline: 42, marker: 43, italic: 44, bold: 45, undo: 60,
  // ED-CIJELI: the rest of the row folds too, as every `.tb[data-tid]` of the prototype's #tools (toolbar2.js TL,
  // more2.js olist, rich.js menu-hl). The row's tools are keyed `row:<data-tool>` and `row:counter:<id>`.
  "row:cite": 90, "row:comment": 85, "row:footnote": 84, "row:table": 83, "row:char": 46, "row:align": 45, "row:insert": 70, "row:send": 68, "row:convert": 65,
  "row:counter:cntHole": 58, "row:counter:cntCmt": 57, "row:counter:cntSrc": 56, "row:find": 55, "row:hole": 50,
  "row:commands": 40, "row:marks": 35, "row:view": 30, "row:export": 28, "row:focus": 15,
  // ED-OGL-17: the sample's bar has none of the four by default (model.js prefs.toolbar) and drops strike first at
  // 587 px (editor.css @container stage), so they fold before every other tool.
  look: 10, clean: 11, sub: 12, sup: 13, strike: 14,
};

/**
 * ED-TRAKA-GORE (Daniel 12. 12.): the one top bar is always one row. Everything else goes to "Više" first; the editing
 * group (Poništi, Ponovi, B, I, marker, lists, Umetni, Navod, Komentar) folds last, only where the width leaves no room.
 * A tool not named here folds before all of them.
 */
export const BAR_FIT_WEIGHT: Readonly<Record<string, number>> = {
  // STUD-3, uredjivac-paneli: Navod, Umetni, B I, the lists and the quote stay longest; then Komentar, Fusnota, Tablica, the special
  // characters and the alignment fold, in that order from the last.
  "row:cite": 90, "row:comment": 34, "row:footnote": 33, "row:table": 32, "row:char": 31, "row:align": 31, bold: 80, italic: 79, underline: 76, undo: 78, redo: 77, "row:insert": 70,
  marker: 32, bulletList: 65, numberedList: 64, quote: 40,
  "row:send": 30, "row:convert": 29, "row:hole": 28, "row:find": 27, "row:marks": 26,
  "row:counter:cntHole": 25, "row:counter:cntCmt": 24, "row:counter:cntSrc": 23,
  "row:commands": 20, "row:view": 19, "row:export": 18, "row:focus": 35,
  // ED-OGL-17: not in the package's row by default (model.js prefs.toolbar), so they go to Više before the rest.
  look: 4, clean: 5, sub: 6, sup: 7, strike: 8,
};
const BAR_DEFAULT_WEIGHT = 10;

/** The row's own tools that can fold: the buttons and menus after the formatting tools, and the counters. */
export const ROW_TOOLS = ":scope > [data-tool], :scope > [data-counters] > [data-counter], :scope > [data-counters] > [data-tool]";

/** The fold key of one of the row's tools. */
export function rowToolKey(tool: HTMLElement): string {
  return tool.dataset.counter !== undefined ? `row:counter:${tool.dataset.counter}` : `row:${tool.dataset.tool ?? ""}`;
}

/** Sent to a folded row tool that is not a button itself (the help menu's box), when Više picks it. */
export const OPEN_FROM_MORE = "ductura:open-from-more";

/** The box a tool's menu opens under: the tool's own, or "Više"'s while the tool is folded into it (no box of its own). */
export function anchorBox(tool: Element): DOMRect {
  const box = tool.getBoundingClientRect();
  if (box.width > 0 || box.height > 0) return box;
  return document.querySelector('[data-student-tools] [data-toolbar-action="more"]')?.getBoundingClientRect() ?? box;
}

const DEFAULT_WEIGHT = 50;

/** The next tool to fold, among those on the bar and not yet folded; null when none is left. */
export function nextToFold(onBar: readonly string[], folded: readonly string[], inBar = false): string | null {
  const left = onBar.filter((id) => !folded.includes(id));
  if (left.length === 0) return null;
  const weight = inBar ? (id: string) => BAR_FIT_WEIGHT[id] ?? BAR_DEFAULT_WEIGHT : (id: string) => FIT_WEIGHT[id] ?? DEFAULT_WEIGHT;
  return left.reduce((least, id) => (weight(id) < weight(least) ? id : least));
}

/** Whether boxes of a wrapping row, in any order (the row reorders them), take more than one row. */
export function spansRows(tops: readonly number[]): boolean {
  return tops.length > 0 && Math.max(...tops) > Math.min(...tops) + 2;
}

/** Whether boxes laid out in a wrapping row went onto a second row (their tops, in order). */
export function wrapsToSecondRow(tops: readonly number[]): boolean {
  const first = tops[0];
  return first !== undefined && tops.some((y) => y > first + 2);
}

/** The student package's mobile.css drops Ponovi at 382 px. Fold it into Više so redo stays reachable.
 *  Umetni stays on the phone bar: it is the only way to the list of things to insert, with the new-work skeleton. */
export function phoneToolbarActions(viewportWidth: number): readonly string[] {
  return viewportWidth <= 382 ? ["undo", "bold", "italic", "row:insert", "row:focus"] : ["undo", "redo", "bold", "italic", "row:insert", "row:focus"];
}
