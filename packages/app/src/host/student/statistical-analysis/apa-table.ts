import type { AnalysisResponse } from "../../analysis/api/run";
import { fixed2, integer, noLeadingZero, percentOne } from "./number-format";
import { statisticalAnalysisText as t } from "./messages.hr";

type Result = AnalysisResponse["result"];

/** A table in APA 7 form, ready to be put in a document: label, title, header, rows, optional note. */
export type ApaTable = {
  readonly label: string;
  readonly title: string;
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly note: string | null;
};

const ND = t.apa.undefinedCell;
const cell = (text: string | null): string => text ?? ND;
const label = (number: number) => t.apa.tableLabel.replace("{number}", String(number));
const hasUndefined = (rows: readonly (readonly string[])[]) => rows.some((row) => row.includes(ND));
const note = (parts: readonly string[], rows: readonly (readonly string[])[]): string | null => {
  const all = hasUndefined(rows) ? [...parts, t.apa.noteUndefined] : [...parts];
  return all.length === 0 ? null : all.join(" ");
};

/**
 * STE-STA-1: the APA tables of one result, numbered from `firstNumber`. Descriptive and correlation give one table,
 * frequencies one per variable. Figures: decimal comma, two decimals, r without a leading zero; `null` is "n.d.",
 * never 0. An empty result gives no table.
 */
export function buildApaTables(result: Result, firstNumber = 1): ApaTable[] {
  switch (result.kind) {
    case "descriptive": {
      if (result.columns.length === 0) return [];
      const d = t.apa.descriptive;
      const rows = result.columns.map((c) => [
        c.name, integer(c.n), cell(fixed2(c.mean)), cell(fixed2(c.sd)), cell(fixed2(c.median)), cell(fixed2(c.min)), cell(fixed2(c.max)),
      ]);
      return [{
        label: label(firstNumber), title: d.title, header: [t.apa.variable, d.n, d.mean, d.sd, d.median, d.min, d.max],
        rows, note: note([t.apa.noteDescriptive], rows),
      }];
    }
    case "frequencies":
      return result.columns.map((c, index) => {
        const f = t.apa.frequencies;
        const rows = c.values.map((v) => [v.value, integer(v.count), cell(percentOne(v.share))]);
        if (c.otherCount > 0) rows.push([f.other, integer(c.otherCount), cell(percentOne(c.n > 0 ? c.otherCount / c.n : null))]);
        return { label: label(firstNumber + index), title: f.title.replace("{name}", c.name), header: [f.value, f.count, f.share], rows, note: note([], rows) };
      });
    case "correlation": {
      if (result.pairs.length === 0) return [];
      const names: string[] = [];
      for (const p of result.pairs) for (const n of [p.a, p.b]) if (!names.includes(n)) names.push(n);
      const lookup = new Map<string, number | null>();
      for (const p of result.pairs) { lookup.set(`${p.a}\u0000${p.b}`, p.r); lookup.set(`${p.b}\u0000${p.a}`, p.r); }
      // Lower triangle, as APA prints a correlation matrix: rows 1..k, columns 1..k-1.
      const header = [t.apa.correlation.name, ...names.slice(0, -1).map((_, i) => String(i + 1))];
      const rows = names.map((row, i) => [
        `${i + 1}. ${row}`,
        ...names.slice(0, -1).map((column, j) => {
          if (j > i) return "";
          if (j === i) return t.apa.diagonal;
          const key = `${row}\u0000${column}`;
          return lookup.has(key) ? cell(noLeadingZero(lookup.get(key) ?? null)) : ND;
        }),
      ]);
      return [{ label: label(firstNumber), title: t.apa.correlation.title, header, rows, note: note([t.apa.noteCorrelation], rows) }];
    }
  }
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** HTML for pasting into the editor or a document: label bold, title italic, three-rule table, note. Every text is escaped. */
export function apaTableToHtml(table: ApaTable): string {
  const head = table.header.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const body = table.rows.map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("");
  const noteHtml = table.note === null ? "" : `<p><em>${escapeHtml(t.apa.noteLabel)}</em> ${escapeHtml(table.note)}</p>`;
  return `<p><strong>${escapeHtml(table.label)}</strong></p><p><em>${escapeHtml(table.title)}</em></p>`
    + `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${noteHtml}`;
}

/** Plain text for pasting where HTML is not taken: tab-separated rows under the label and title; tabs and line breaks in data become spaces. */
export function apaTableToText(table: ApaTable): string {
  const flat = (text: string) => text.replace(/[\t\r\n]+/g, " ");
  const lines = [flat(table.label), flat(table.title), table.header.map(flat).join("\t"), ...table.rows.map((row) => row.map(flat).join("\t"))];
  if (table.note !== null) lines.push(`${t.apa.noteLabel} ${flat(table.note)}`);
  return lines.join("\n");
}
