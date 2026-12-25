import { tocHr as t } from "./messages.hr";

/** The title drawn over a table or under a figure, with its number. A manually typed "Slika 12." prefix is shown only once, without rewriting the student's title. */
export function captionText(label: string, item: { readonly n: number; readonly title: string }): string {
  const title = label === t.sheetFigure ? item.title.replace(/^slika\s+\d+[.:](?:\s+|$)/iu, "")
    : label === t.sheetTable ? item.title.replace(/^tablica\s+\d+[.:](?:\s+|$)/iu, "") : item.title;
  return `${label}${item.n > 0 ? ` ${item.n}` : ""}. ${title || t.sheetPrikazUntitled}`;
}
