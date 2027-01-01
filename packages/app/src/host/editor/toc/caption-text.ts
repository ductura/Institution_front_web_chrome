import { tocHr as t } from "./messages.hr";

/** The title drawn over a table or under a figure, with its number. A manually typed "Slika 12." prefix is shown only once, without rewriting the student's title. */
export function captionText(label: string, item: { readonly n: number | string; readonly title: string }): string {
  const title = label === t.sheetFigure ? item.title.replace(/^slika\s+(?:[A-Z]{1,2})?\d+[.:](?:\s+|$)/iu, "")
    : label === t.sheetTable ? item.title.replace(/^tablica\s+(?:[A-Z]{1,2})?\d+[.:](?:\s+|$)/iu, "") : item.title;
  return `${label}${item.n !== 0 ? ` ${item.n}` : ""}. ${title || t.sheetPrikazUntitled}`;
}

const MAX_LIST_LENGTH = 72;
const graphemes = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("hr", { granularity: "grapheme" }) : null;

/** Only the list entry is abbreviated. Keep the numbered caption intact for the sheet and accessible name. */
export function listCaption(label: string, item: { readonly n: number | string; readonly title: string }) {
  const full = captionText(label, item);
  if (full.length <= MAX_LIST_LENGTH || label === t.sheetListing) return { text: full };
  const letters = graphemes ? Array.from(graphemes.segment(full), part => part.segment) : Array.from(full);
  if (letters.length <= MAX_LIST_LENGTH) return { text: full };
  const prefix = letters.slice(0, MAX_LIST_LENGTH - 1).join("");
  const lastWord = prefix.replace(/\s+\S*$/u, "");
  // A long unbroken title should still show more than its number.
  const visible = lastWord.length >= MAX_LIST_LENGTH / 2 ? lastWord : prefix;
  return { text: visible.trimEnd() + "…", full };
}
