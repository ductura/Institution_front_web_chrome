"use client";

import { useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog, Select, cssZoomOf } from "@ductura/ui";

import { statusHostHr } from "./messages.hr";
import { currentSheet, rememberPlace, returnOffset, sheetOffset, sheetStops, type ReadingPlace, type Sheet } from "./page-jump";

const t = statusHostHr.pageJump;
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
  return { stage, pages, current };
}

/** Scroll the reading surface, leaving the student's selection, undo stack and journal untouched. */
export function PageJump({ editor }: { editor: Editor }) {
  const select = useRef<HTMLSelectElement>(null);
  const [previous, setPrevious] = useState<ReadingPlace | null>(null);
  const [dialog, setDialog] = useState<{ options: ReturnType<typeof optionOf>[]; key: string; changed?: boolean } | null>(null);
  function open(changed = false) {
    const view = read(editor);
    if (previous?.stage !== view?.stage) setPrevious(null);
    setDialog({ options: view?.pages.map(optionOf) ?? [], key: view?.current?.key ?? "", changed });
  }
  function move(back: boolean) {
    const view = read(editor);
    if (!view) return open(true);
    const { stage, pages } = view;
    const sheet = pages.find((item) => item.key === dialog?.key);
    const zoom = cssZoomOf(stage);
    const offset = back ? returnOffset(stage, pages, zoom, previous)
      : sheet ? sheetOffset(stage, sheet, zoom) : null;
    if (offset === null) {
      if (back) setPrevious(null);
      return open(true);
    }
    setPrevious(back ? null : rememberPlace(stage, pages, zoom));
    setDialog(null);
    // The modal restores focus to its invoker on close. Move it only once that has happened.
    requestAnimationFrame(() => {
      if (!stage.isConnected || editor.isDestroyed) return;
      stage.focus({ preventScroll: true });
      stage.scrollTop = offset;
    });
  }
  return <>
    <button type="button" aria-haspopup="dialog" data-status-act="page" onClick={() => open()}>{t.title}</button>
    {dialog && <Dialog open sheet title={t.title} initialFocus={select} onClose={() => setDialog(null)}
      error={dialog.changed ? t.changed : undefined}
      actions={<>
        {previous && <Button tone="quiet" onClick={() => move(true)}>{t.back}</Button>}
        {dialog.options.length > 0 && <Button onClick={() => move(false)}>{t.go}</Button>}
      </>}>
      {dialog.options.length > 0 ? <div ref={(node) => { select.current = node?.querySelector("select") ?? null; }}>
        <Select label={t.label} hint={t.hint} options={dialog.options}
          value={dialog.key} onChange={(event) => setDialog({ options: dialog.options, key: event.currentTarget.value })} />
      </div> : <p>{t.none}</p>}
    </Dialog>}
  </>;
}
