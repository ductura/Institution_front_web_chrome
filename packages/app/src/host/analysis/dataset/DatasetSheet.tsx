import type { DataTableColumn } from "@ductura/ui";

import { RuledTable } from "../../shared/ruled-table/RuledTable";
import study from "../../student/study/study.module.css";
import look from "../look.module.css";
import { formatNumber } from "../result/format";
import type { Cell, Dataset } from "./infer-kinds";
import { datasetMessages as t } from "./messages.hr";

/** How many rows of the set the sheet shows; the rest is said in words. */
export const SHOWN_ROWS = 8;

/** The loaded set as it will be sent: its columns with their kind and the first rows; the chosen columns are tinted. */
export function DatasetSheet({ dataset, picked = [], empty }: { dataset: Dataset | null; picked?: readonly string[]; empty: string }) {
  if (dataset === null) return <section className={`${study.sheet} ${look.sheet} ${look.blank}`}><p role="status">{empty}</p></section>;
  const columns = dataset.columns.map((column, index): DataTableColumn<readonly Cell[]> => ({
    id: column.name, numeric: column.kind === "numeric",
    header: `${column.name} (${column.kind === "numeric" ? t.numeric : t.category})`,
    cell: (row) => { const value = row[index] ?? null; return value === null ? "" : typeof value === "number" ? formatNumber(value) : value; },
  }));
  const rows = dataset.rows.slice(0, SHOWN_ROWS);
  const more = dataset.rows.length - rows.length;
  return (
    <section className={`${study.sheet} ${look.sheet}`}>
      <h2>{t.title}</h2>
      <p>{t.size.replace("{rows}", String(dataset.rows.length)).replace("{columns}", String(dataset.columns.length))}</p>
      <RuledTable caption={t.preview} hideCaption columns={columns} rows={rows} rowKey={(row) => String(rows.indexOf(row))} empty={t.columns} picked={new Set(picked)} />
      {more > 0 ? <p>{t.moreRows.replace("{n}", String(more))}</p> : null}
    </section>
  );
}
