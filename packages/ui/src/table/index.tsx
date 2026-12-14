"use client";

import { Fragment, useId, useMemo, useState, type ReactNode } from "react";

import { Skeleton } from "../components/Skeleton";
import { tableMessages as t } from "./messages.hr";
import { nextSort, sortRows, type SortKey, type SortState } from "./sort";
import styles from "./table.module.css";

export type DataTableColumn<R> = {
  id: string;
  header: string;
  cell: (row: R) => ReactNode;
  /** When given, the header is a button that sorts by this key. */
  sortValue?: (row: R) => SortKey;
  /** The column that names the row (e.g. the student): its cells are row headers. */
  rowHeader?: boolean;
  numeric?: boolean;
};

export type DataTableProps<R> = {
  caption: ReactNode;
  columns: readonly DataTableColumn<R>[];
  rows: readonly R[];
  rowKey: (row: R) => string;
  /** Shown in one cell under the headers when there are no rows. */
  empty: ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  initialSort?: SortState;
  /** A plain row header and one summary remain visible when the mobile row folds. */
  summaryColumn?: string;
  /** Slice only after sorting the complete filtered result. */
  range?: { start: number; end: number };
  details?: (row: R) => ReactNode;
};

const ARROWS = { ascending: "↑", descending: "↓" } as const;

/**
 * A data table (WEB-29): a native table with a caption, column headers with
 * scope="col" and the naming column as scope="row" headers, so a screen
 * reader reads the header with each cell. Sorting is a button in the header
 * (Enter or Space), shown by aria-sort and announced once. On a narrow screen
 * the table scrolls inside a focusable region instead of losing its shape.
 * VIZ-POLIR-2: up to 640 px each row is a card with the column name over each
 * value; the explicit roles keep the table semantics once the parts are blocks.
 */
export function DataTable<R>({
  caption, columns, rows, rowKey, empty, loading = false, loadingLabel = t.loading, initialSort, summaryColumn, range, details,
}: DataTableProps<R>) {
  const captionId = useId();
  const sortable = columns.filter(c => c.sortValue);
  const [sort, setSort] = useState<SortState | null>(initialSort ?? null);
  const [announced, setAnnounced] = useState("");

  const sorted = useMemo(() => {
    const key = sort ? columns.find((column) => column.id === sort.column)?.sortValue : undefined;
    return key && sort ? sortRows(rows, key, sort.direction) : rows;
  }, [rows, columns, sort]);

  function press(column: DataTableColumn<R>) {
    const next = nextSort(sort, column.id);
    setSort(next);
    setAnnounced(t.sortedBy.replace("{column}", column.header).replace("{direction}", t[next.direction]));
  }

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const shown = range ? sorted.slice(range.start, range.end) : sorted;
  const fold = !!summaryColumn && columns.some(c => c.rowHeader) && columns.some(c => c.id === summaryColumn);
  function toggle(id: string) {
    setExpanded((old) => {
      const next = new Set(old);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  const numeric = (column: DataTableColumn<R>) => (column.numeric ? true : undefined);
  const body = loading
    ? <tr><td colSpan={columns.length}><Skeleton label={loadingLabel} /></td></tr>
    : sorted.length === 0
      ? <tr><td colSpan={columns.length} className={styles.empty}>{empty}</td></tr>
      : shown.map((row) => {
        const id = rowKey(row);
        const open = expanded.has(id);
        return (
          <Fragment key={id}>
            <tr role="row" data-fold={fold ? (open ? "open" : "closed") : undefined}>
              {columns.map((column) => column.rowHeader
                ? <th key={column.id} scope="row" role="rowheader" data-numeric={numeric(column)}>
                    {fold || details ? (
                      <button type="button" className={styles.disclose} data-mobile={!details || undefined}
                        aria-expanded={open} onClick={() => toggle(id)}>
                        {column.cell(row)} <span aria-hidden="true">{open ? "−" : "+"}</span>
                      </button>
                    ) : null}
                    {!details && (fold ? <span className={styles.wide}>{column.cell(row)}</span> : column.cell(row))}
                  </th>
                : <td key={column.id} role="cell" data-label={column.header} data-summary={fold && column.id === summaryColumn || undefined}
                    data-numeric={numeric(column)}>{column.cell(row)}</td>)}
            </tr>
            {details && open && <tr role="row" className={styles.detail}><td role="cell" colSpan={columns.length}>{details(row)}</td></tr>}
          </Fragment>
        );
      });

  return (
    <div className={styles.wrap} data-list-table={fold || undefined}>
      {fold && sortable.length > 0 && (
        <div className={styles.mobileSort}>
          <select aria-label={t.sort} value={sort?.column ?? ""} onChange={(event) => {
            const column = sortable.find(c => c.id === event.target.value);
            if (column) press(column);
            else { setSort(null); setAnnounced(""); }
          }}>
            <option value="">{t.sort}</option>
            {sortable.map(c => <option key={c.id} value={c.id}>{c.header}</option>)}
          </select>
          {sort && <button type="button" aria-label={t.reverse} onClick={() => {
            const column = sortable.find(c => c.id === sort.column);
            if (column) press(column);
          }}>{ARROWS[sort.direction]}</button>}
        </div>
      )}
      <div role="region" aria-labelledby={captionId} tabIndex={0} className={styles.scroll}>
        <table role="table" className={styles.table} aria-busy={loading || undefined}>
          <caption id={captionId} className={styles.caption}>{caption}</caption>
          <thead role="rowgroup">
            <tr role="row">
              {columns.map((column) => {
                const direction = sort?.column === column.id ? sort.direction : undefined;
                return (
                  <th key={column.id} scope="col" role="columnheader" aria-sort={column.sortValue ? direction : undefined} data-numeric={numeric(column)} data-sortable={column.sortValue ? true : undefined}>
                    {column.sortValue
                      ? (
                        <button type="button" className={styles.sort} onClick={() => press(column)}>
                          {column.header}
                          <span aria-hidden="true" className={styles.arrow}>{direction ? ARROWS[direction] : "↕"}</span>
                        </button>
                      )
                      : column.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody role="rowgroup">{body}</tbody>
        </table>
      </div>
      <p role="status" className={styles.hidden}>{announced}</p>
    </div>
  );
}
