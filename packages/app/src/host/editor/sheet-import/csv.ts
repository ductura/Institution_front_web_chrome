// TABLICA-XLSX-CSV-UVOZ-WEB: a small CSV reader (RFC 4180 quoting) with no dependency. Pure: text in, rows of text out.
// The delimiter is the one among ";", ",", tab that the first lines use most (Croatian Excel writes ";" because the
// decimal separator is a comma). Nothing is cut: a text over the limits is refused by the caller, which sees the counts.

export type CsvRows = { readonly rows: string[][]; readonly delimiter: ";" | "," | "\t" };

const DELIMITERS = [";", ",", "\t"] as const;

/** The delimiter most used outside quotes in the first 20 lines; ";" on a tie with none. */
export function detectDelimiter(text: string): ";" | "," | "\t" {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  let lines = 0;
  for (let i = 0; i < text.length && lines < 20; i += 1) {
    const ch = text[i]!;
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === "\n") lines += 1;
    else if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
  }
  let best: ";" | "," | "\t" = ";";
  let most = 0;
  for (const d of DELIMITERS) {
    const n = counts.get(d)!;
    if (n > most) { best = d; most = n; }
  }
  return best;
}

/** Parses CSV text. A leading byte order mark is dropped; "" inside quotes is one quote; CRLF, LF and CR end a row. */
export function parseCsv(input: string, delimiter?: ";" | "," | "\t"): CsvRows {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const sep = delimiter ?? detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let touched = false;
  const endField = () => { row.push(field); field = ""; };
  const endRow = () => { endField(); rows.push(row); row = []; touched = false; };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === "") { quoted = true; touched = true; continue; }
    if (ch === sep) { endField(); touched = true; continue; }
    if (ch === "\r") { if (text[i + 1] === "\n") i += 1; endRow(); continue; }
    if (ch === "\n") { endRow(); continue; }
    field += ch;
    touched = true;
  }
  if (touched || field !== "" || row.length > 0) endRow();
  return { rows, delimiter: sep };
}
