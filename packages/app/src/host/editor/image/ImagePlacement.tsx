"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/core";
import { NodeSelection, type Transaction } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { Button, Dialog, TextField } from "@ductura/ui";
import { CropDialog } from "../../../../../../src/components/editor/rich/table-image/CropDialog";
import { tableImageMessages } from "../../../../../../src/components/editor/rich/table-image/messages.hr";
import { copyPicture } from "../../../../../../src/components/editor/rich/table-image/picture-copy";
import { normalizeCrop } from "../../../../../../src/components/editor/rich/table-image/image-ops";
import type { ChartSource, ImageCrop } from "../../../../../editor-core/src/document/document/schema";
import { CHART_KINDS, IMAGE_GROUP_COLUMNS, IMAGE_USAGE_RIGHTS, MAX_FIGURE_TEXT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { canJoinNext, figureAt, joinNextImage, moveInGroup, setImageGroup, ungroupImages } from "../../../../../editor-core/src/editor/image-groups";
import { fittingAttrs } from "../../../../../editor-core/src/editor/interop-v4";
import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar";
import { askForCaption } from "../caption/caption-edit";
import { captionHr } from "../caption/messages.hr";
import { startCropOnSheet, type SheetCrop } from "./crop-on-sheet";
import { IMAGE_ACTION_EVENT, type ImageAction } from "./image-action-event";
import { imageHostHr as t } from "./messages.hr";
import { chartLink } from "../table/chart-link";
import { tableHr } from "../table/messages.hr";
import { tableInUse } from "../table/table-edit";
import { requestToolbarAction } from "../toolbar/palette-request";
import { chartSourceTable, linkedChartTable, useTableChart } from "../table/useTableChart";
import type { DragAlign } from "./resize-width";
import styles from "./ImagePlacement.module.css";
import { placementHr } from "./placement.hr";
import "./image-wrap.css";

function current(editor: Editor) {
  if (editor.isDestroyed || !editor.isEditable) return null;
  const selection = editor.state.selection;
  return selection instanceof NodeSelection && selection.node.type.name === "image" ? selection : null;
}

/** The canvas the sheet has drawn the picture on: always the whole picture, also when a crop shows only a part. */
function pictureOf(editor: Editor, selection: NodeSelection): HTMLCanvasElement | null {
  const block = editor.isDestroyed ? null : editor.view.nodeDOM(selection.from);
  return block instanceof HTMLElement ? block.querySelector("canvas") : null;
}

/** Changes the picture in one step of its own, so one Ctrl+Z takes it back. A filter can refuse the dispatch. */
function change(editor: Editor, selection: NodeSelection, attrs: Record<string, unknown>): boolean {
  if (current(editor) !== selection) return false;
  const tr = closeHistory(editor.state.tr);
  tr.setNodeMarkup(selection.from, undefined, fittingAttrs({ ...selection.node.attrs, ...attrs }));
  tr.setSelection(NodeSelection.create(tr.doc, selection.from));
  editor.view.dispatch(tr);
  const doc = editor.state.doc;
  if (doc === tr.before || selection.from >= doc.content.size) return false;
  const applied = doc.nodeAt(selection.from);
  // A previously unidentified block can receive its ID in an appended transaction.
  return !!applied && applied.hasMarkup(selection.node.type, { ...applied.attrs, ...attrs }, selection.node.marks)
    && (!selection.node.attrs.nodeId || applied.attrs.nodeId === selection.node.attrs.nodeId);
}

function Crop({ editor, selection, close }: { editor: Editor; selection: NodeSelection; close: () => void }) {
  const [stale, setStale] = useState(false);
  const [picture] = useState(() => pictureOf(editor, selection));
  return <CropDialog picture={picture} initial={(selection.node.attrs.crop as ImageCrop | null) ?? undefined} onClose={close}
    error={stale ? t.changed : undefined}
    onApply={(crop) => { if (change(editor, selection, { crop })) close(); else setStale(true); }} />;
}

function Placement({ editor, selection, close, v5 }: { v5: boolean; editor: Editor; selection: NodeSelection; close: () => void }) {
  const [align, setAlign] = useState<DragAlign>(selection.node.attrs.align);
  const [width, setWidth] = useState<number>(selection.node.attrs.widthPercent);
  const supported = v5 && selection.node.attrs.landscape !== true;
  const initialWrap = supported && selection.node.attrs.wrap === true;
  const [wrap, setWrap] = useState(initialWrap);
  const [stale, setStale] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const following = selection.$to.nodeAfter;
  const excerpt = following?.type.name === "paragraph" ? following.textContent.slice(0, 600) : "";
  useEffect(() => {
    if (canvas.current && copyPicture(pictureOf(editor, selection), canvas.current, (selection.node.attrs.crop as ImageCrop | null) ?? undefined)) setDrawn(true);
  }, [editor, selection]);
  const beside = align !== "center" && width <= 70;
  const blocked = supported && wrap && !beside;
  const apply = () => {
    const attrs = supported ? { wrap: wrap ? true : null } : {};
    if (change(editor, selection, { align, widthPercent: width, ...attrs })) close(); else setStale(true);
  };
  const floating = wrap && align !== "center" && width <= 70 && !!excerpt;
  return <Dialog open sheet title={t.placement} onClose={close} error={stale ? t.changed : undefined} actions={<>
    <Button tone="quiet" onClick={close}>{t.cancelPlacement}</Button>
    <Button disabled={stale || blocked || ((!supported || wrap === initialWrap) && align === selection.node.attrs.align && width === selection.node.attrs.widthPercent)}
      onClick={apply}>{supported ? placementHr.apply : t.apply}</Button>
  </>}>
    <div className={styles.layout}>
      <div>
        <div className={styles.controls}>
          {(["left", "center", "right"] as const).map((side) =>
            <Button key={side} tone="quiet" aria-pressed={align === side} onClick={() => setAlign(side)}>{t[side]}</Button>)}
        </div>
        <label className={styles.width}>{t.imageWidth} · {width} %
          <input type="range" min={20} max={100} value={width} onChange={(e) => setWidth(e.currentTarget.valueAsNumber)} />
        </label>
        {(excerpt || initialWrap) && <>
          <label className={styles.wrap}><input type="checkbox" checked={wrap} onChange={(e) => setWrap(e.currentTarget.checked)} />
            {supported ? placementHr.wrap : t.wrap}</label>
          {wrap && <p className={styles.note} role="status">{supported ? (beside ? placementHr.narrow : placementHr.hint) : (floating ? t.previewOnly : t.wrapHint)}</p>}
        </>}
      </div>
      <div className={styles.preview}>
        <div className={styles.picture} data-side={align} data-wrap={floating || undefined} style={{ width: width + "%" }}>
          <canvas aria-hidden="true" ref={canvas} hidden={!drawn} />
          {!drawn && <span>{selection.node.attrs.title || t.altFallback}</span>}
        </div>
        {excerpt}
      </div>
    </div>
  </Dialog>;
}

// Compare only the selected v5 chart. The saved hash covers the header flag and rows, not
// the visible table number or caption. A failed comparison says nothing about freshness.
type ChartRows = readonly (readonly string[])[];
function ChartStatus({ source, rows, header }: { source: ChartSource; rows: ChartRows; header: boolean }) {
  const [checked, setChecked] = useState<{ rows: ChartRows; header: boolean; hash: string }>();
  const { tableId, kind } = source;
  useEffect(() => {
    let live = true;
    void chartLink(kind, tableId, header, rows).then(({ tableSha256 }) => {
      if (live) setChecked({ rows, header, hash: tableSha256 });
    }).catch(() => { /* Keep manual refresh available even without Web Crypto. */ });
    return () => { live = false; };
  }, [kind, tableId, header, rows]);
  const stale = checked?.rows === rows && checked.header === header && checked.hash !== source.tableSha256;
  return <span role="status">{stale ? tableHr.chartStale : null}</span>;
}

const REFRESH = { bar: tableHr.chartRefreshBar, line: tableHr.chartRefreshLine, scatter: tableHr.chartRefreshScatter, pie: tableHr.chartRefreshPie };

/** A picture drawn from a table offers its kind where it was clicked; each choice draws it anew from that table. */
function ChartChoice({ editor, selection, workId, version }: { editor: Editor; selection: NodeSelection; workId: string; version: number | undefined }) {
  const makeChart = useTableChart(editor, workId, version);
  const { doc } = editor.state;
  const linked = version === 5 ? linkedChartTable(doc, selection.node.attrs.chartSource) : null;
  const table = version === 5 ? linked : chartSourceTable(doc, selection.node.attrs.source);
  if (!table) return null;
  const data = linked && doc.nodeAt(linked.at)?.attrs;
  const active = () => current(editor) === selection && editor.state.doc === doc;
  const edit = () => {
    if (!linked || !active()) return;
    const grid = editor.view.nodeDOM(linked.at);
    if (!(grid instanceof HTMLElement) || grid.closest('[aria-hidden="true"]')) return;
    const cell = grid.querySelector<HTMLElement>('[data-row="0"][data-col="0"]');
    if (!cell) return;
    // The existing dialog acts on the last focused cell. Never let a stale cell answer for this picture.
    cell.focus();
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== doc || cell.ownerDocument.activeElement !== cell) return;
    const used = tableInUse(editor);
    if (used?.grid === grid && used.target.attrs.nodeId === linked.id) requestToolbarAction("editTable");
  };
  // The header mark is the table's own; the picture is then drawn again from it.
  const markHeader = (header: boolean) => {
    if (!linked || !active() || !editor.isEditable) return;
    const attrs = editor.state.doc.nodeAt(linked.at)?.attrs;
    editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(linked.at, undefined, { ...attrs, header }));
    const { kind } = selection.node.attrs.chartSource as ChartSource;
    void makeChart(kind, linked.id, { node: selection.node, at: selection.from });
  };
  return <span role="group" aria-label={tableHr.chartKind(table.number)}>
    {data && <ChartStatus source={selection.node.attrs.chartSource} rows={data.rows} header={data.header === true} />}
    {data && <label className={styles.wrap}><input type="checkbox" checked={data.header === true}
      onChange={(e) => markHeader(e.currentTarget.checked)} />{tableHr.chartHeader}</label>}
    {CHART_KINDS.map((kind) => <Button key={kind} tone="quiet" onPointerDown={(e) => e.preventDefault()}
      onClick={() => { if (active()) void makeChart(kind, table.id, { node: selection.node, at: selection.from }); }}>
      {REFRESH[kind]}</Button>)}
    {linked && <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={edit}>{tableHr.editMenu}</Button>}
  </span>;
}

/** ED-POB-141: several pictures as one figure: join, columns, the figure's title, the order and apart again. */
function GroupChoice({ editor, selection }: { editor: Editor; selection: NodeSelection }) {
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState("");
  const { doc } = editor.state;
  const figure = figureAt(doc, selection.from);
  const group = figure[0]?.group;
  const at = figure.findIndex((picture) => picture.pos === selection.from);
  const run = (tr: Transaction | null, pos = selection.from) => {
    if (!tr || editor.isDestroyed || !editor.isEditable || editor.state.doc !== doc) return;
    closeHistory(tr);
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
  };
  const button = (label: string, onClick: () => void, off = false, pressed?: boolean) => (
    <Button tone="quiet" disabled={off} aria-pressed={pressed} onPointerDown={(e) => e.preventDefault()} onClick={onClick}>{label}</Button>
  );
  const join = canJoinNext(doc, selection.from) && button(t.groupJoin, () => run(joinNextImage(editor.state, selection.from, () => crypto.randomUUID())));
  if (!group) return <>{join}</>;
  const move = (by: -1 | 1) => { const moved = moveInGroup(editor.state, selection.from, by); if (moved) run(moved.tr, moved.pos); };
  return <span role="group" aria-label={t.group}>
    {join}
    {IMAGE_GROUP_COLUMNS.map((columns) => <span key={columns}>{button(t.groupColumns[columns], () => run(setImageGroup(editor.state, selection.from, { columns })), false, group.columns === columns)}</span>)}
    {button(t.groupEarlier, () => move(-1), at <= 0)}
    {button(t.groupLater, () => move(1), at >= figure.length - 1)}
    {button(t.groupTitle, () => { setTitle(group.title ?? ""); setNaming(true); })}
    {button(t.groupApart, () => run(ungroupImages(editor.state, selection.from)))}
    {naming && <Dialog open title={t.groupTitle} onClose={() => setNaming(false)} actions={<>
      <Button tone="quiet" onClick={() => setNaming(false)}>{t.cancel}</Button>
      <Button onClick={() => { run(setImageGroup(editor.state, selection.from, { title })); setNaming(false); }}>{t.groupSave}</Button>
    </>}>
      <TextField label={t.groupTitle} value={title} maxLength={MAX_FIGURE_TEXT_CODE_POINTS} onChange={(e) => setTitle(e.target.value)} />
    </Dialog>}
  </span>;
}

export function ImagePlacement({ editor, workId = "", version, onReplace }: {
  editor: Editor; workId?: string; version?: number;
  /** Picks a file that takes the place of the chosen picture. */
  onReplace?: (selection: NodeSelection) => void;
}) {
  const selected = useSyncExternalStore((sync) => {
    editor.on("transaction", sync); editor.on("update", sync);
    return () => { editor.off("transaction", sync); editor.off("update", sync); };
  }, () => current(editor), () => null);
  const [target, setTarget] = useState<NodeSelection | null>(null);
  const [cropping, setCropping] = useState<NodeSelection | null>(null);
  const [onSheet, setOnSheet] = useState<{ selection: NodeSelection; crop: SheetCrop; refused?: boolean } | null>(null);
  // The frame belongs to one chosen picture: any other selection, a change of the picture or leaving takes it away.
  useEffect(() => {
    if (onSheet && onSheet.selection !== selected) setOnSheet(null);
  }, [onSheet, selected]);
  const activeCrop = onSheet?.crop;
  useEffect(() => () => activeCrop?.stop(), [activeCrop]);
  // NAR-5: the same two buttons, asked for from the right-click menu.
  useEffect(() => {
    if (editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const onAction = (event: Event) => {
      const selection = current(editor);
      if (!selection) return;
      if ((event as CustomEvent<ImageAction>).detail === "placement") setTarget(selection); else onReplace?.(selection);
    };
    dom.addEventListener(IMAGE_ACTION_EVENT, onAction);
    return () => dom.removeEventListener(IMAGE_ACTION_EVENT, onAction);
  }, [editor, onReplace]);
  if (!selected && !target && !cropping) return null;
  // The frame held the focus; it goes back to the text, so that undo reaches the editor.
  const leaveCrop = () => { setOnSheet(null); editor.view.focus(); };
  const startCrop = (selection: NodeSelection) => {
    const crop = startCropOnSheet(editor.view.nodeDOM(selection.from), selection.node.attrs.crop as ImageCrop | null, leaveCrop);
    if (crop) setOnSheet({ selection, crop }); else setCropping(selection);
  };
  if (onSheet && onSheet.selection === selected) {
    return <BelowBar>
      {onSheet.refused ? <span role="alert">{t.changed}</span> : <span role="status">{t.cropHint}</span>}
      <Button onPointerDown={(e) => e.preventDefault()} onClick={() => {
        if (change(editor, onSheet.selection, { crop: normalizeCrop(onSheet.crop.value()) })) leaveCrop();
        else setOnSheet({ ...onSheet, refused: true });
      }}>{t.cropApply}</Button>
      <Button tone="quiet" onPointerDown={(e) => e.preventDefault()} onClick={() => onSheet.crop.reset()}>{tableImageMessages.cropReset}</Button>
      <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => { setOnSheet(null); setCropping(onSheet.selection); }}>{t.cropSliders}</Button>
      <Button tone="quiet" onPointerDown={(e) => e.preventDefault()} onClick={leaveCrop}>{t.cancel}</Button>
    </BelowBar>;
  }
  return <BelowBar>
    <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => setTarget(selected)}>{t.placement}</Button>
    {selected?.node.attrs.attachmentId && <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => startCrop(selected)}>{tableImageMessages.crop}</Button>}
    {selected && onReplace && <Button tone="quiet" onPointerDown={(e) => e.preventDefault()} onClick={() => onReplace(selected)}>{t.replace}</Button>}
    {selected && <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => askForCaption(editor.view.dom, { pos: selected.from })}>{captionHr.open}</Button>}
    {selected && version === 5 && <label className={styles.right}>{t.usageRight}
      <select value={String(selected.node.attrs.usageRight ?? "")} onChange={(e) => { change(editor, selected, { usageRight: e.currentTarget.value || null }); }}>
        {(["", ...IMAGE_USAGE_RIGHTS] as const).map((right) => <option key={right} value={right}>{t.usageRights[right]}</option>)}
      </select></label>}
    {selected && version === 5 && <GroupChoice editor={editor} selection={selected} />}
    {selected && workId !== "" && <ChartChoice editor={editor} selection={selected} workId={workId} version={version} />}
    {target && <Placement v5={version === 5} editor={editor} selection={target} close={() => setTarget(null)} />}
    {cropping && <Crop editor={editor} selection={cropping} close={() => setCropping(null)} />}
  </BelowBar>;
}
