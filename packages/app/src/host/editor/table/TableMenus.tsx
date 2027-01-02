"use client";
// ED-TRAKA-TABLICE: the commands of the table's plate as one row of menus. Every command keeps the name it has in the
// "Uredi tablicu" dialog; one that cannot run now stays in its menu, unavailable, with the reason under it.
import { ContextMenu, Icon, cssZoomOf, type MenuEntry, type MenuPoint } from "@ductura/ui";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { useEscLayer } from "@/components/editor/esc-layers";
import { requestShortcutList } from "../../../../../../src/components/editor/commands/shortcut-definitions.ts";
import { tableImageMessages as names } from "../../../../../../src/components/editor/rich/table-image/messages.hr.ts";
import { canAddColumn, canAddRow, canDeleteColumn, canDeleteRow, coveredCells } from "../../../../../../src/components/editor/rich/table-image/table-ops.ts";
import type { TableAction } from "../../../../../../src/components/editor/rich/table-image/TableBar.tsx";
import { plateMenuPlace, type Box, type Clear } from "../plate/plate-place";
import { captionHr } from "../caption/messages.hr.ts";
import { convertHr } from "../convert/messages.hr.ts";
import { ToolbarMenuLayer } from "../toolbar/ToolbarBehaviour";
import type { SortRefusal, Total } from "./table-calc.ts";
import { tableLimitsHr as limits } from "./table-limits.messages.hr";
import { tableHr as t } from "./messages.hr.ts";
import { rectFill, wholeLine, type CellMove, type selectedTableState } from "./table-edit.ts";
import { FILL_NAMES, TABLE_FILLS, recentFills } from "./table-fills.ts";
import styles from "./TableMenus.module.css";

type Table = NonNullable<ReturnType<typeof selectedTableState>>;

/** Small drawings of the tools, on the 16 px grid of the main bar's icons. */
const SHAPES = {
  row: <path d="M2 3h12v10H2zM2 6.5h12M2 9.5h12" />,
  column: <path d="M2 3h12v10H2zM6 3v10M10 3v10" />,
  cells: <path d="M2 3h12v10H2zM8 3v10M2 8h6" />,
  look: <path d="M2 3h12v10H2zM2 6h12M4.5 4.5h7M4.5 8.5h7M4.5 10.7h4" />,
  title: <path d="M3 3h10M8 3v5M2.5 11h11M4.5 13.5h7" />,
  cancel: <path d="M4 4l8 8M12 4l-8 8" />,
  more: <path d="M3.5 8h.01M8 8h.01M12.5 8h.01" strokeWidth="2.4" />,
} satisfies Record<string, ReactNode>;
export const Shape = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{SHAPES[name]}</svg>
);

/** The drawn table, and the cell its commands act on: a menu leaves them in sight, so that a colour is seen as it is chosen. */
const ActsOn = createContext<{ grid: HTMLElement; row: number; column: number } | null>(null);
const stageOf = (grid: HTMLElement) => grid.closest<HTMLElement>("[data-work-scroll]");

function clearOf(at: { grid: HTMLElement; row: number; column: number }): Clear {
  const object: Box = at.grid.getBoundingClientRect();
  const range = [...at.grid.querySelectorAll("[data-range-cell]")];
  const cells = range.length ? range : [...at.grid.querySelectorAll(`[data-row="${at.row}"][data-col="${at.column}"]`)];
  const boxes = cells.map((cell) => cell.getBoundingClientRect());
  const chosen = boxes.length === 0 ? object : {
    top: Math.min(...boxes.map((box) => box.top)), bottom: Math.max(...boxes.map((box) => box.bottom)),
    left: Math.min(...boxes.map((box) => box.left)), right: Math.max(...boxes.map((box) => box.right)),
  };
  const stage = stageOf(at.grid)?.getBoundingClientRect();
  return { object, chosen, ceiling: stage?.top ?? 0, floor: stage?.bottom ?? innerHeight };
}

/** Moves the sheet up by screen pixels (down when below zero); at its end it gets the missing room until the menu closes. */
function lift(stage: HTMLElement, by: number): void {
  const zoom = cssZoomOf(stage), goal = stage.scrollTop + by / zoom;
  const go = () => stage.scrollTo({ top: goal, behavior: "instant" });
  go();
  const missing = goal - stage.scrollTop;
  if (missing < 1) return;
  stage.style.paddingBlockEnd = `${Math.ceil(Number.parseFloat(getComputedStyle(stage).paddingBlockEnd) + missing)}px`;
  go();
}

type Structure = () => { row: number; split: string | null; join: string | null; header: boolean; run: (kind: "split" | "join") => void };

function BarMenu({ label, icon, bare = false, entries, onSelect, structure }: { structure?: Structure; label: string; icon: ReactNode; bare?: boolean; entries: MenuEntry[]; onSelect: (id: string) => void }) {
  const [anchor, setAnchor] = useState<(MenuPoint & { plan?: ReturnType<Structure> }) | null>(null);
  const tool = useRef<HTMLButtonElement>(null);
  const layer = useContext(ToolbarMenuLayer);
  const close = () => setAnchor(null);
  useEscLayer(anchor !== null, close);
  const actsOn = useContext(ActsOn), opened = anchor !== null, grid = actsOn?.grid;
  useEffect(() => {
    if (!opened || !grid) return undefined;
    return () => { const stage = stageOf(grid); if (stage) stage.style.paddingBlockEnd = ""; };
  }, [opened, grid]);
  // Check references only when opening More. Keep the table pair and row from this opening.
  const plan = anchor?.plan;
  const extra: MenuEntry[] = [];
  if (plan) {
    extra.push({ kind: "item", id: "split", label: t.splitTable(plan.row + 1), disabled: !!plan.split });
    if (plan.split) extra.push({ kind: "note", label: plan.split });
    extra.push({ kind: "item", id: "join", label: t.joinTables, disabled: !!plan.join });
    if (plan.join) extra.push({ kind: "note", label: plan.join });
    else if (plan.header) extra.push({ kind: "note", label: t.joinHeader });
    extra.push({ kind: "separator" });
  }
  return <>
    <button ref={tool} type="button" className={styles.tool} aria-haspopup="menu" aria-expanded={anchor !== null} aria-label={label} title={label}
      // With the mouse the focus stays in the cell, and the menu gives it back there: the writer goes on typing.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setAnchor({ x: box.left, y: box.bottom, ...(structure && { plan: structure() }) });
      }}>
      {icon}{!bare && <span>{label}</span>}{!bare && <Icon name="chevronDown" />}
    </button>
    {anchor && createPortal(<ContextMenu anchor={anchor} entries={plan ? [...extra, ...entries] : entries} label={label} onClose={close}
      onSelect={(id) => { if (id === "split" || id === "join") plan?.run(id); else onSelect(id); }}
      place={(size, viewport) => {
        const own = tool.current!, plate = own.closest<HTMLElement>("[data-object-plate]") ?? own;
        const { scroll, ...at } = plateMenuPlace(own.getBoundingClientRect(), plate.getBoundingClientRect(), plate.dataset["place"] === "side", size, viewport, actsOn ? clearOf(actsOn) : undefined);
        const stage = actsOn && scroll !== 0 ? stageOf(actsOn.grid) : null;
        if (stage) lift(stage, scroll);
        return at;
      }} />, layer ?? document.body)}
  </>;
}

/** On a phone the rarer tools go under the last button, so that no name is cut. */
const NARROW = "(max-width: 560px)";
function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof matchMedia === "function" && matchMedia(NARROW).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return undefined;
    const query = matchMedia(NARROW), read = () => setNarrow(query.matches);
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return narrow;
}

const on = (active: boolean | undefined, label: string) => (active ? `✓ ${label}` : label);

export type WidthChange = "wider" | "narrower" | "even";

const LINES = [[null, t.linesAll], ["noVertical", t.linesNoVertical], ["outer", t.linesOuter], ["three", t.linesThree], ["none", t.linesNone]] as const;

/** ED-POB-138: a ready look is only a set of the table's own switches, so it saves and exports as they do. */
const PRESETS = [
  [t.presetScientific, { header: true, stripes: false, lineStyle: "three" }],
  [t.presetSurvey, { header: true, stripes: false, lineStyle: null }],
  [t.presetCompare, { header: true, stripes: true, lineStyle: "noVertical" }],
] as const;
export type TablePreset = (typeof PRESETS)[number][1];

export function TableMenus({ grid, table, cell, canMerge, mergeTooLong, chosenFill, picking, canMove, sortable, canTotal, canRound, onSort, onTotal, onRound, onWidth, onAction, onMove, onHeaderFill, onCellFill, onLines, onPreset, onRange, onCaption, onConvert, onPreview, structure }: {
  structure: Structure;
  grid: HTMLElement; table: Table; cell: { row: number; column: number }; canMerge: boolean; mergeTooLong: boolean;
  /** The one colour of the chosen cells, "mixed" or null; undefined while a single cell is chosen. */
  chosenFill: string | null | undefined; picking: boolean;
  canMove: (way: CellMove) => boolean;
  /** Why the rows cannot be sorted, or null when they can. */
  sortable: SortRefusal | null; canTotal: boolean; onSort: (down: boolean) => void; onTotal: (total: Total) => void;
  canRound: boolean; onRound: (decimals: number) => void;
  /** Undefined where the document keeps no widths (v4). */
  onWidth: ((way: WidthChange) => void) | undefined;
  onAction: (action: TableAction) => void; onMove: (way: CellMove) => void; onHeaderFill: (color: string | null) => void; onLines: (style: Table["lineStyle"]) => void; onPreset: (preset: TablePreset) => void; onCellFill: (color: string | null, whole?: "row" | "column") => void;
  onRange: () => void; onCaption: () => void; onConvert: () => void; onPreview: () => void;
}) {
  const merged = (table.merges ?? []).some((m) => cell.row >= m.row && cell.row < m.row + m.rowSpan && cell.column >= m.column && cell.column < m.column + m.columnSpan);
  const covered = chosenFill === undefined && coveredCells(table).has(`${cell.row},${cell.column}`);
  const cellFill = chosenFill === undefined
    ? (table.cellFills ?? []).find((f) => f.row === cell.row && f.column === cell.column)?.color
    : chosenFill ?? undefined;
  const item = (id: TableAction, label: string, enabled = true): MenuEntry => ({ kind: "item", id, label, disabled: !enabled });
  const width = (way: WidthChange, label: string): MenuEntry => ({ kind: "item", id: `width:${way}`, label });
  const move = (way: CellMove, label: string): MenuEntry => ({ kind: "item", id: `move:${way}`, label, disabled: !canMove(way) });
  const remove = (id: TableAction, label: string, enabled: boolean): MenuEntry => ({ kind: "item", id, label, disabled: !enabled, danger: true });
  const why = (show: boolean, label: string): MenuEntry[] => (show ? [{ kind: "note", label }] : []);
  const swatch = (prefix: string, color: string, now: string | undefined, enabled: boolean): MenuEntry => (
    { kind: "item", id: prefix + color, label: FILL_NAMES[color] ?? t.otherFill, swatch: color, checked: now === color, disabled: !enabled });
  const colours = (prefix: string, now: string | undefined, enabled: boolean): MenuEntry[] => [
    ...(now === "mixed" ? [{ kind: "note" as const, label: `✓ ${names.fillMixed}` }] : []),
    { kind: "item", id: prefix, label: names.fillNone, swatch: null, checked: !now, disabled: !enabled },
    ...[...TABLE_FILLS, ...(now && now !== "mixed" && !(TABLE_FILLS as readonly string[]).includes(now) ? [now] : [])].map((color) => swatch(prefix, color, now, enabled)),
  ];
  const run = (id: string) => {
    if (id.startsWith("fill:")) onCellFill(id.slice(5) || null);
    else if (id.startsWith("rowFill:")) onCellFill(id.slice(8) || null, "row");
    else if (id.startsWith("columnFill:")) onCellFill(id.slice(11) || null, "column");
    else if (id.startsWith("headerFill:")) onHeaderFill(id.slice(11) || null);
    else if (id.startsWith("preset:")) onPreset(PRESETS[Number(id.slice(7))]![1]);
    else if (id.startsWith("lines:")) onLines((id.slice(6) || null) as Table["lineStyle"]);
    else if (id === "caption") onCaption();
    else if (id.startsWith("width:")) onWidth?.(id.slice(6) as WidthChange);
    else if (id === "sort:up" || id === "sort:down") onSort(id === "sort:down");
    else if (id === "sum" || id === "average") onTotal(id);
    else if (id.startsWith("round:")) onRound(Number(id.slice(6)));
    else if (id.startsWith("move:")) onMove(id.slice(5) as CellMove);
    else if (id === "range") onRange();
    else if (id === "preview") onPreview();
    else if (id === "convert") onConvert();
    else if (id === "keys") requestShortcutList();
    else onAction(id as TableAction);
  };
  const addRow = canAddRow(table), addColumn = canAddColumn(table), dropRow = canDeleteRow(table), dropColumn = canDeleteColumn(table);
  const narrow = useNarrow();
  const look: MenuEntry[] = [
    item("header", on(table.header, names.header)), item("stripes", on(table.stripes, names.stripes)), item("landscape", on(table.landscape, names.landscape)),
    ...((table.rows[0]?.length ?? 0) < 2 ? [] : [{ kind: "item" as const, id: "preview", label: t.previewTitle }]),
    ...(table.lineStyle === undefined ? [] : [
      { kind: "separator" as const }, { kind: "heading" as const, label: t.presets },
      ...PRESETS.map(([label], at): MenuEntry => ({ kind: "item", id: `preset:${at}`, label })),
      { kind: "separator" as const }, { kind: "heading" as const, label: t.lines },
      ...LINES.map(([style, label]): MenuEntry => ({ kind: "item", id: `lines:${style ?? ""}`, label: on(table.lineStyle === style, label) })),
    ]),
  ];
  const recent = recentFills();
  /** The one colour of the whole row or column of the cell, or "mixed". */
  const lineFill = (line: "row" | "column") => rectFill(table, wholeLine(table, cell, line)) ?? undefined;
  const shownFill = cellFill && cellFill !== "mixed" ? cellFill : undefined;
  return (
    <ActsOn value={{ grid, row: cell.row, column: cell.column }}><div role="toolbar" aria-label={names.tableBar}>
      <BarMenu label={t.rowMenu} icon={<Shape name="row" />} onSelect={run} entries={[
        { kind: "heading", label: t.rowAt(cell.row + 1) },
        item("rowBefore", names.rowBefore, addRow), item("rowAdd", names.rowAdd, addRow), ...why(!addRow, limits.size),
        { kind: "separator" }, move("rowUp", t.moveRowUp), move("rowDown", t.moveRowDown),
        { kind: "separator" }, { kind: "heading", label: t.rowFill }, ...colours("rowFill:", lineFill("row"), true),
        { kind: "separator" }, ...why(!dropRow, names.lastRow), remove("rowDelete", names.rowDelete, dropRow),
      ]} />
      <BarMenu label={t.columnMenu} icon={<Shape name="column" />} onSelect={run} entries={[
        { kind: "heading", label: t.columnAt(cell.column + 1) },
        item("columnBefore", names.columnBefore, addColumn), item("columnAdd", names.columnAdd, addColumn), ...why(!addColumn, limits.size),
        { kind: "separator" }, move("columnLeft", t.moveColumnLeft), move("columnRight", t.moveColumnRight),
        { kind: "separator" }, ...why(sortable !== null, sortable === "merged" ? t.sortMerged : t.sortFew),
        { kind: "item", id: "sort:up", label: t.sortUp, disabled: sortable !== null }, { kind: "item", id: "sort:down", label: t.sortDown, disabled: sortable !== null },
        { kind: "separator" }, ...why(!canTotal, t.totalPlace),
        { kind: "item", id: "sum", label: t.sum, disabled: !canTotal }, { kind: "item", id: "average", label: t.average, disabled: !canTotal },
        { kind: "separator" }, ...why(!canRound, t.roundNone),
        ...[0, 1, 2, 3].map((n): MenuEntry => ({ kind: "item", id: `round:${n}`, label: t.round(n), disabled: !canRound })),
        ...(onWidth && (table.rows[0]?.length ?? 0) > 1 ? [{ kind: "separator" as const }, width("wider", t.widen), width("narrower", t.narrow), width("even", t.evenWidths)] : []),
        { kind: "separator" }, { kind: "heading", label: t.columnFill }, ...colours("columnFill:", lineFill("column"), true),
        { kind: "separator" }, ...why(!dropColumn, names.lastColumn), remove("columnDelete", names.columnDelete, dropColumn),
      ]} />
      <BarMenu label={t.cellsMenu} icon={<Shape name="cells" />} onSelect={run} entries={[
        { kind: "item", id: "range", label: picking ? t.cancelRange : t.chooseRange },
        merged ? item("unmerge", names.unmerge) : item("merge", names.merge, canMerge), ...why(!merged, mergeTooLong ? limits.merge : names.mergeNote),
      ]} />
      <BarMenu label={t.colourMenu} onSelect={run} icon={<i className={styles.fill} data-empty={!shownFill || undefined} style={{ background: shownFill }} />} entries={[
        ...(recent.length ? [{ kind: "heading" as const, label: t.recentFills }, ...recent.map((color) => swatch("fill:", color, cellFill, !covered)), { kind: "separator" as const }] : []),
        { kind: "heading", label: names.cellFill }, ...colours("fill:", cellFill, !covered),
        { kind: "separator" }, { kind: "heading", label: names.headerFill }, ...colours("headerFill:", table.headerFill ?? undefined, !!table.header),
      ]} />
      {!narrow && <BarMenu label={t.lookMenu} icon={<Shape name="look" />} onSelect={run} entries={look} />}
      {!narrow && <button type="button" className={styles.tool} aria-haspopup="dialog" aria-label={captionHr.open} title={captionHr.open} onClick={onCaption}>
        <Shape name="title" /><span>{t.titleTool}</span>
      </button>}
      <BarMenu label={t.moreMenu} structure={structure} bare icon={<Shape name="more" />} onSelect={run} entries={[
        ...(narrow ? [{ kind: "item" as const, id: "caption", label: captionHr.open }, ...look, { kind: "separator" as const }] : []),
        { kind: "item", id: "convert", label: convertHr.tableToText }, { kind: "item", id: "keys", label: t.keysMenu },
      ]} />
    </div></ActsOn>
  );
}
