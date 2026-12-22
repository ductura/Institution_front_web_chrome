"use client";

import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog, Select, cssZoomOf } from "@ductura/ui";

import { statusHostHr } from "./messages.hr";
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

/** Scroll the reading surface, leaving the student's selection, undo stack and journal untouched. */
/** `bare`: no button of its own (the sample's status bar has none); the window opens from the tool row's "Idi na stranicu". */
export function PageJump({ editor, bare = false }: { editor: Editor; bare?: boolean }) {
  const select = useRef<HTMLSelectElement>(null);
  const [previous, setPrevious] = useState<ReadingPlace | null>(null);
  const [dialog, setDialog] = useState<{ parts: Part[]; options: ReturnType<typeof optionOf>[]; key: string; changed?: boolean } | null>(null);
  const [fromToolbar, setFromToolbar] = useState(false);
  useEffect(() => {
    if (editor.isDestroyed) return;
    const root = editor.view.dom;
    const show = () => { setFromToolbar(true); open(); };
    root.addEventListener(jumpEvent, show);
    return () => root.removeEventListener(jumpEvent, show);
  }, [editor, previous]);
  function open(changed = false) {
    const view = read(editor);
    if (previous?.stage !== view?.stage) setPrevious(null);
    setDialog({ parts: view ? [...view.parts.keys()] : [], options: view?.pages.map(optionOf) ?? [], key: view?.current?.key ?? "", changed });
  }
  function move(back: boolean, part?: Part) {
    const view = read(editor);
    if (!view) return open(true);
    const { stage, pages, areas, parts } = view;
    const target = part ? parts.get(part) : pages.find((item) => item.key === dialog?.key)?.start;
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
  const modal = dialog && <Dialog open sheet title={t.title} initialFocus={select} onClose={() => setDialog(null)}
      error={dialog.changed ? t.changed : undefined}
      actions={<>
        {previous && <Button tone="quiet" onClick={() => move(true)}>{t.back}</Button>}
        {dialog.options.length > 0 && <Button onClick={() => move(false)}>{t.go}</Button>}
      </>}>
      <div role="group" aria-label={t.parts} style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBlockEnd: 12 }}>
        {dialog.parts.map((part) => <Button key={part} tone="quiet" size="small"
          onClick={() => move(false, part)}>{t[part]}</Button>)}
      </div>
      {dialog.options.length > 0 ? <div ref={(node) => { select.current = node?.querySelector("select") ?? null; }}>
        <Select style={{ fontSize: "max(1rem, 16px)" }} label={t.label} hint={t.hint} options={dialog.options}
          value={dialog.key} onChange={(event) => setDialog({ parts: dialog.parts, options: dialog.options, key: event.currentTarget.value })} />
      </div> : <p>{t.none}</p>}
    </Dialog>;
  // The phone hides the status bar. A toolbar request must open outside its hidden ancestors.
  return <>
    {bare ? null : <button type="button" aria-haspopup="dialog" data-status-act="page"
      onClick={() => { setFromToolbar(false); open(); }}>{t.title}</button>}
    {modal && (fromToolbar || bare) ? createPortal(modal, document.body) : modal}
  </>;
}
