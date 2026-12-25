import type { DataTableColumn } from "@ductura/ui";

import look from "../look/look.module.css";
import styles from "./RuledTable.module.css";

/** A table as it is printed: every row and column under a line. It never sorts. A wide one scrolls inside its own frame. */
export function RuledTable<Row>({ caption, hideCaption = false, columns, rows, rowKey, empty, picked }: {
  caption: string; hideCaption?: boolean; columns: readonly DataTableColumn<Row>[]; rows: readonly Row[]; rowKey: (row: Row) => string; empty: string;
  /** The columns to tint, by id. */
  picked?: ReadonlySet<string>;
}) {
  return (
    <div className={styles.scroll} tabIndex={0} role="region" aria-label={caption}>
      <table className={styles.table}>
        <caption className={hideCaption ? look.sr : undefined}>{caption}</caption>
        <thead><tr>{columns.map((c) => <th key={c.id} scope="col" data-numeric={c.numeric || undefined} data-picked={picked?.has(c.id) || undefined}>{c.header}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 ? <tr><td colSpan={columns.length}>{empty}</td></tr> : rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((c) => {
                const cell = { "data-numeric": c.numeric || undefined, "data-picked": picked?.has(c.id) || undefined, children: c.cell(row) };
                return c.rowHeader ? <th key={c.id} scope="row" {...cell} /> : <td key={c.id} {...cell} />;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
