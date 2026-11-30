import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DataTable, type DataTableColumn } from "./index";

/**
 * VIZ-POLIR-2 (VIZ-PREGLED-MAIN, P1): up to 640 px a row is a card. The parts carry explicit
 * roles so they keep the table semantics as blocks, and each value carries its column name.
 */
type Row = { id: string; who: string; words: number };
const columns: DataTableColumn<Row>[] = [
  { id: "who", header: "Student", cell: (r) => r.who, rowHeader: true, sortValue: (r) => r.who },
  { id: "words", header: "Riječi zaredom", cell: (r) => r.words, numeric: true },
];
const html = renderToStaticMarkup(
  <DataTable caption="Priloženi razgovori" columns={columns} rows={[{ id: "a", who: "Demo Kompost", words: 9 }]} rowKey={(r) => r.id} empty="" />,
);

describe("VIZ-POLIR-2: a row is a card on a narrow screen", () => {
  it("keeps the table roles explicit", () => {
    expect(html).toMatch(/<table role="table"/);
    expect(html.match(/role="rowgroup"/g)).toHaveLength(2);
    expect(html).toMatch(/<th scope="col" role="columnheader"/);
    expect(html).toMatch(/<th scope="row" role="rowheader"[^>]*>Demo Kompost</);
    expect(html).toMatch(/<td role="cell" data-label="Riječi zaredom"/);
  });
  it("marks the sortable header, the one that stays visible", () => {
    expect(html.match(/data-sortable="true"/g)).toHaveLength(1);
  });
  it("lays the rows out as glass cards up to 640 px", () => {
    const css = readFileSync(new URL("./table.module.css", import.meta.url), "utf8");
    const narrow = css.slice(css.indexOf("@media (max-width: 640px)"));
    expect(narrow).toMatch(/\.table tbody tr \{[^}]*border-radius:\s*var\(--radius-glass/);
    expect(narrow).toMatch(/td\[data-label\]::before \{[^}]*content:\s*attr\(data-label\)/);
    expect(narrow).toMatch(/th:not\(\[data-sortable\]\) \{[^}]*clip-path/);
  });
});
