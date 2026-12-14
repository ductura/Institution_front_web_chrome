"use client";
import { searchMatcher } from "../search";

import { Fragment, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { Skeleton } from "../components/Skeleton";
import { uiMessagesFor, useUiLocale } from "../i18n";
import { useHiddenColumns } from "./columns";
import { nextSort, sortRows, type SortKey, type SortState } from "./sort";
import styles from "./table.module.css";

// An inline picker shifts rows when it collapses. Wait for click so the
// pointer's original target receives its action before the layout changes.
function dismissOutside(picker: HTMLDetailsElement | null) {
  if (!picker) return;
  const outside = (event: MouseEvent) => {
    if (picker.open && !event.composedPath().includes(picker)) picker.open = false;
  };
  picker.ownerDocument.addEventListener("click", outside, true);
  return () => picker.ownerDocument.removeEventListener("click", outside, true);
}

export type DataTableColumn<R> = {
  id: string;
  header: string;
  cell: (row: R) => ReactNode;
  /** When given, the header is a button that sorts by this key. */
  sortValue?: (row: R) => SortKey;
  /** The column that names the row (e.g. the student): its cells are row headers. */
  rowHeader?: boolean;
  numeric?: boolean;
  /** Short visible context for a mobile summary value, e.g. a count without units. */
  mobileSummaryLabel?: string;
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
  /** Controlled state for hosts that restore a specific history entry. */
  sortState?: SortState | null;
  onSortChange?: (sort: SortState | null) => void;
  expandedRows?: readonly string[];
  onExpandedRowsChange?: (ids: string[]) => void;
  /** A plain row header and one summary remain visible when the mobile row folds. */
  summaryColumn?: string;
  /** Slice only after sorting the complete filtered result. */
  range?: { start: number; end: number };
  /** Plain text on fully loaded, unpaginated lists. Paged lists filter before passing rows. */
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchText?: (row: R) => string;
  showCount?: boolean;
  /** Static schema ids only. Always keep row, summary and action columns available. */
  columnPicker?: { scope: string; optional: readonly string[] };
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
  caption, columns: allColumns, rows, rowKey, empty, loading = false, loadingLabel, initialSort, summaryColumn, range, details,
  searchQuery, onSearchChange, searchText, showCount, columnPicker, sortState, onSortChange, expandedRows, onExpandedRowsChange,
}: DataTableProps<R>) {
  const locale = useUiLocale();
  const t = uiMessagesFor(locale).table;
  const captionId = useId();
  const { hidden, save } = useHiddenColumns(columnPicker?.scope);
  const optional = allColumns.filter(c => !c.rowHeader && c.id !== summaryColumn && columnPicker?.optional.includes(c.id));
  const columns = useMemo(() => {
    if (!columnPicker || !hidden.length) return allColumns;
    const visible = allColumns.filter(c => c.rowHeader || c.id === summaryColumn ||
      !columnPicker?.optional.includes(c.id) || !hidden.includes(c.id));
    return visible.length ? visible : allColumns;
  }, [allColumns, columnPicker, hidden, summaryColumn]);
  const searchField = useRef<HTMLInputElement>(null);
  const [localQuery, setLocalQuery] = useState("");
  const query = searchQuery ?? localQuery;
  function setQuery(next: string) {
    if (searchQuery === undefined) setLocalQuery(next);
    onSearchChange?.(next);
  }
  function clearSearch() {
    setQuery("");
    searchField.current?.focus();
  }
  const searchable = searchText && !range;
  const term = searchable ? query.trim() : "";
  const sortable = columns.filter(c => c.sortValue);
  const [localSort, setLocalSort] = useState<SortState | null>(initialSort ?? null);
  const requestedSort = sortState === undefined ? localSort : sortState;
  function setSort(next: SortState | null) {
    if (sortState === undefined) setLocalSort(next);
    onSortChange?.(next);
  }
  const sort = sortable.some(c => c.id === requestedSort?.column) ? requestedSort : null;
  const [announced, setAnnounced] = useState("");

  const sorted = useMemo(() => {
    const key = sort ? columns.find((column) => column.id === sort.column)?.sortValue : undefined;
    const match = searchMatcher(term, locale);
    const matches = term && searchText ? rows.filter(row => match(searchText(row))) : rows;
    return key && sort ? sortRows(matches, key, sort.direction) : matches;
  }, [rows, columns, sort, searchText, term, locale]);

  const noMatchId = term && !loading && sorted.length === 0 ? captionId + "-no-match" : undefined;

  function press(column: DataTableColumn<R>) {
    const next = nextSort(sort, column.id);
    setSort(next);
    setAnnounced(t.sortedBy.replace("{column}", column.header).replace("{direction}", t[next.direction]));
  }

  const [localRows, setLocalRows] = useState<string[]>([]);
  const expanded = new Set(expandedRows ?? localRows);
  const shown = range ? sorted.slice(range.start, range.end) : sorted;
  const fold = !!summaryColumn && columns.some(c => c.rowHeader) && columns.some(c => c.id === summaryColumn);
  const canExpand = !!details || (fold && columns.some(c => !c.rowHeader && c.id !== summaryColumn));
  function toggle(id: string) {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    const ids = [...next];
    if (expandedRows === undefined) setLocalRows(ids);
    onExpandedRowsChange?.(ids);
  }
  const numeric = (column: DataTableColumn<R>) => (column.numeric ? true : undefined);
  const body = loading
    ? <tr><td colSpan={columns.length}><Skeleton label={loadingLabel ?? t.loading} /></td></tr>
    : sorted.length === 0
      ? <tr><td colSpan={columns.length} className={styles.empty} id={noMatchId}>{term ? t.noMatch : empty}</td></tr>
      : shown.map((row) => {
        const id = rowKey(row);
        const open = expanded.has(id);
        return (
          <Fragment key={id}>
            <tr role="row" data-fold={fold ? (open ? "open" : "closed") : undefined}>
              {columns.map((column) => column.rowHeader
                ? <th key={column.id} scope="row" role="rowheader" data-numeric={numeric(column)}>
                    {canExpand ? (
                      <button type="button" className={styles.disclose} data-mobile={!details || undefined}
                        aria-expanded={open} onClick={() => toggle(id)}>
                        {column.cell(row)} <span aria-hidden="true">{open ? "−" : "+"}</span>
                      </button>
                    ) : null}
                    {!details && (canExpand ? <span className={styles.wide}>{column.cell(row)}</span> : column.cell(row))}
                  </th>
                : <td key={column.id} role="cell" data-label={column.header} data-summary={fold && column.id === summaryColumn || undefined}
                    data-numeric={numeric(column)}>
                    {fold && column.id === summaryColumn && column.mobileSummaryLabel && (
                      <span className={styles.summaryLabel} aria-hidden="true">{column.mobileSummaryLabel} </span>
                    )}
                    {column.cell(row)}
                  </td>)}
            </tr>
            {details && open && <tr role="row" className={styles.detail}><td role="cell" colSpan={columns.length}>{details(row)}</td></tr>}
          </Fragment>
        );
      });

  return (
    <div className={styles.wrap} data-list-table={fold || undefined}>
      {(searchable || showCount || optional.length > 0) && (
        <div className={styles.controls} role="group" aria-labelledby={captionId}>
          {searchable && <input ref={searchField} type="search" aria-label={t.search} aria-describedby={noMatchId} placeholder={t.search} value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key !== "Escape" || !query || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              clearSearch();
            }} />}
          {query && searchable && <button type="button" onClick={clearSearch}>{t.clear}</button>}
          {(showCount || searchable) && !loading && <span role="status">{t.count.replace("{count}", String(sorted.length))}</span>}
          {optional.length > 0 && (
            <details className={styles.picker} ref={dismissOutside} onKeyDown={event => {
              const picker = event.currentTarget;
              if (!picker.open || event.key !== "Escape" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.stopPropagation();
              picker.open = false;
              picker.querySelector("summary")?.focus();
            }}>
              <summary>{t.columns}</summary>
              <div>
                {optional.map(c => {
                  const visible = columns.includes(c);
                  return <label key={c.id}>
                    <input type="checkbox" checked={visible} disabled={visible && columns.length === 1}
                      onChange={() => {
                        save(optional.filter(item => item === c ? visible : !columns.includes(item)).map(item => item.id));
                        if (sort?.column === c.id) { setSort(null); setAnnounced(""); }
                      }} />
                    {c.header}
                  </label>;
                })}
                <button type="button" onClick={() => save([])}>{t.showAll}</button>
              </div>
            </details>
          )}
        </div>
      )}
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
      <div role="region" aria-labelledby={captionId} tabIndex={0} className={styles.scroll} data-long={!loading && shown.length >= 12 || undefined}>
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
