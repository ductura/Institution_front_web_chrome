// WEB-LEKTA-JEZGRA: the lines of the panel as words; pure, so the wording is tested without a browser.
import { lektaCoreText as t } from "./messages.hr";
import type { CoreItem, CoreReport } from "./report";

const fill = (text: string, values: Readonly<Record<string, string | number>>) => text.replace(/\{(\w+)\}/gu, (_, key: string) => String(values[key] ?? ""));

export type CoreLine = { readonly id: CoreItem["id"]; readonly label: string; readonly state: string; readonly detail: string };

function detailOf(item: CoreItem): string {
  const d = t.detail;
  const v = item.values;
  const bad = item.status === "deviation";
  switch (item.id) {
    case "headings": return fill(bad ? d.headingsBad : d.headingsOk, v);
    case "numbering": return fill(bad ? d.numberingBad : d.numberingOk, v);
    case "sections": return bad ? fill(d.sectionsMissing, v) : d.sectionsOk;
    case "scope": return fill(bad ? ("min" in v ? d.scopeBelow : d.scopeAbove) : item.status === "note" ? d.scopeNote : d.scopeOk, v);
    case "contents": return fill(d.contents, v);
    case "elements": return fill(bad ? d.elementsBad : d.elementsOk, v);
    case "consistency": return fill(bad ? d.consistencyBad : d.consistencyOk, v);
  }
}

const stateOf = (item: CoreItem) => item.status === "deviation" ? t.deviation : item.status === "note" ? t.note : t.ok;

/** Items with nothing to check against (`none`) are left out: there is nothing to say about them. */
export const linesOf = (report: CoreReport): readonly CoreLine[] =>
  report.items.filter((item) => item.status !== "none").map((item) => ({ id: item.id, label: t.items[item.id], state: stateOf(item), detail: detailOf(item) }));

export const summaryOf = (report: CoreReport): string => report.deviations === 0 ? t.allOk : fill(t.deviations, { n: report.deviations });
