"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog, Select, cssZoomOf } from "@ductura/ui";

import { statusHostHr } from "./messages.hr";
import { PAGED_KEY } from "../paged/paged-plugin";
import { PageTiles, type Tile } from "./PageTiles";
import { WorkMap } from "./WorkMap";
import { workMap, type WorkMapSnapshot } from "./work-map";
import { workMapHr } from "./work-map.hr";
import { tileLines, watchSheets } from "./page-tiles";
import { currentSheet, rememberPlace, returnOffset, sheetOffset, sheetStops, readingAreas, workParts, type Part, type ReadingPlace, type Sheet } from "./page-jump";

const t = statusHostHr.pageJump;
const jumpEvent = "ductura:page-jump";
export function requestPageJump(editor: Editor) {
  if (!editor.isDestroyed) editor.view.dom.dispatchEvent(new Event(jumpEvent));
}
function optionOf(sheet: Sheet) {
  const description = sheet.kind === "cover" ? t.cover : sheet.kind === "contents" ? t.contents : "";
  const parts = [sheet.label || (!description ? t.unnamed : ""), description, t.sheet(sheet.index)];
  return { value: sheet.key, label: parts.filter(Boolean).join(" · ") };
}

function read(editor: Editor) {
  if (editor.isDestroyed) return null;
  const article = editor.view.dom.closest<HTMLElement>("article");
  const stage = article?.closest<HTMLElement>("[data-work-scroll]");
  if (!article || !stage) return null;
  const pages = sheetStops(article);
  const box = stage.getBoundingClientRect();
  const current = currentSheet(pages, box.top + box.height / 5);
  return { stage, pages, current, areas: readingAreas(article, pages), parts: workParts(article, editor.view.dom) };
}

function tilesOf(editor: Editor, pages: Sheet[]): Tile[] {
  const lines = tileLines(editor.state.doc, PAGED_KEY.getState(editor.state)?.breaks ?? [], pages);
  return pages.map((sheet, i) => ({ ...optionOf(sheet), start: sheet.start, number: sheet.kind === "body" ? sheet.label || String(sheet.index) : t[sheet.kind], lines: lines[i]! }));
}

/** Scroll the reading surface, leaving the student's selection, undo stack and journal untouched. */
/** `bare`: no button of its own (the sample's status bar has none); the window opens from the tool row's "Idi na stranicu". */
export function PageJump({ editor, bare = false }: { editor: Editor; bare?: boolean }) {
  const select = useRef<HTMLSelectElement>(null);
  const [previous, setPrevious] = useState<ReadingPlace | null>(null);
  const [dialog, setDialog] = useState<{ parts: Part[]; options: ReturnType<typeof optionOf>[]; tiles: Tile[]; key: string; changed?: boolean; map?: WorkMapSnapshot } | null>(null);
  const [fromToolbar, setFromToolbar] = useState(false);
  useEffect(() => {
    if (editor.isDestroyed) return;
    const root = editor.view.dom;
    const show = () => { setFromToolbar(true); open(); };
    root.addEventListener(jumpEvent, show);
    return () => root.removeEventListener(jumpEvent, show);
  }, [editor, previous]);
  const map = dialog?.map;
  const showingPages = !!dialog && !map;
  useEffect(() => {
    if (!showingPages || editor.isDestroyed) return;
    const article = editor.view.dom.closest("article");
    if (!article) return;
    return watchSheets(article, () => {
      const view = read(editor);
      if (!view) return;
      const tiles = tilesOf(editor, view.pages);
      const options = view.pages.map(optionOf);
      setDialog((current) => {
        if (!current || current.map) return current;
        const key = options.some((option) => option.value === current.key) ? current.key : view.current?.key ?? "";
        return { ...current, tiles, options, key, changed: current.changed || key !== current.key };
      });
    });
  }, [editor, showingPages]);
  useEffect(() => {
    if (!map || editor.isDestroyed) return;
    const invalidate = () => {
      if (!editor.isDestroyed && !map.current(editor.state)) open(true);
    };
    editor.on("transaction", invalidate);
    invalidate();
    return () => { editor.off("transaction", invalidate); };
  }, [editor, map, previous]);
  function open(changed = false) {
    const view = read(editor);
    if (previous?.stage !== view?.stage) setPrevious(null);
    setDialog({ parts: view ? [...view.parts.keys()] : [], options: view?.pages.map(optionOf) ?? [], tiles: view ? tilesOf(editor, view.pages) : [], key: view?.current?.key ?? "", changed });
  }
  function move(back: boolean, part?: Part, key = dialog?.key) {
    const view = read(editor);
    if (!view) return open(true);
    const { stage, pages, areas, parts } = view;
    const target = part ? parts.get(part) : pages.find((item) => item.key === key)?.start;
    const zoom = cssZoomOf(stage);
    const offset = back ? returnOffset(stage, areas, zoom, previous)
      : target ? sheetOffset(stage, { start: target }, zoom) : null;
    if (offset === null) {
      if (back) setPrevious(null);
      return open(true);
    }
    setPrevious(back ? null : rememberPlace(stage, areas, zoom));
    setDialog(null);
    // The modal restores focus to its invoker on close. Move it only once that has happened.
    requestAnimationFrame(() => {
      if (!stage.isConnected || editor.isDestroyed) return;
      stage.focus({ preventScroll: true });
      stage.scrollTop = offset;
    });
  }
  function jumpToParagraph(pos: number) {
    const view = read(editor);
    if (!view || !map?.current(editor.state)) return open(true);
    const { stage, areas } = view;
    function target() {
      if (editor.isDestroyed || !map?.current(editor.state)) return null;
      const element = editor.view.nodeDOM(pos);
      return element instanceof HTMLElement && stage.contains(element) && element.getClientRects().length ? element : null;
    }
    if (!target()) return open(true);
    setPrevious(rememberPlace(stage, areas, cssZoomOf(stage)));
    setDialog(null);
    requestAnimationFrame(() => {
      // Re-resolve after the dialog restores focus. A changed document must not redirect this jump.
      const start = target();
      if (!start || !stage.isConnected) return;
      stage.focus({ preventScroll: true });
      stage.scrollTop = sheetOffset(stage, { start }, cssZoomOf(stage));
    });
  }
  const modal = map ? <WorkMap map={map} onPick={jumpToParagraph} onBack={() => open()} onClose={() => setDialog(null)} />
    : dialog && <Dialog open sheet title={t.title} initialFocus={select} onClose={() => setDialog(null)}
      error={dialog.changed ? t.changed : undefined}
      actions={<>
        {previous && <Button tone="quiet" onClick={() => move(true)}>{t.back}</Button>}
        {dialog.options.length > 0 && <Button onClick={() => move(false)}>{t.go}</Button>}
      </>}>
      <div role="group" aria-label={t.parts} style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBlockEnd: 12 }}>
        <Button tone="quiet" size="small" aria-haspopup="dialog"
          onClick={() => { if (!editor.isDestroyed) setDialog({ ...dialog, map: workMap(editor.state) }); }}>
          {workMapHr.title}
        </Button>
        {dialog.parts.map((part) => <Button key={part} tone="quiet" size="small"
          onClick={() => move(false, part)}>{t[part]}</Button>)}
      </div>
      {dialog.tiles.length > 1 && <PageTiles label={t.tiles} tiles={dialog.tiles} current={dialog.key}
        onPick={(value) => move(false, undefined, value)} />}
      {dialog.options.length > 0 ? <div ref={(node) => { select.current = node?.querySelector("select") ?? null; }}>
        <Select style={{ fontSize: "max(1rem, 16px)" }} label={t.label} hint={t.hint} options={dialog.options}
          value={dialog.key} onChange={(event) => setDialog({ ...dialog, key: event.currentTarget.value })} />
      </div> : <p>{t.none}</p>}
    </Dialog>;
  // The phone hides the status bar. A toolbar request must open outside its hidden ancestors.
  return <>
    {bare ? null : <button type="button" aria-haspopup="dialog" data-status-act="page"
      onClick={() => { setFromToolbar(false); open(); }}>{t.title}</button>}
    {modal && (fromToolbar || bare) ? createPortal(modal, document.body) : modal}
  </>;
}
