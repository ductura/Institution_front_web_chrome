"use client";

// ED-POB-94: a click on the caption or the source of a table, a picture or a listing opens its fields beside that place;
// on a phone they open as a sheet, above the keyboard (as the other windows of ED-POB-96).
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Button, Dialog, Popover } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { fitsBesideText } from "../marks/beside-text";
import marks from "../marks/Marks.module.css";
import { Foot } from "../shell/sample-parts";
import sheet from "../shell/ogl-dialog.module.css";
import {
  CAPTION_EVENT, captionAt, captionFields, captionLimit, captionPlace, captionValues, isCaptionKind, saveCaption,
  type CaptionEventDetail, type CaptionField, type CaptionKind, type CaptionValues,
} from "./caption-edit";
import { captionHr as t } from "./messages.hr";
import "./caption.css";

type Open = { readonly pos: number; readonly node: PmNode; readonly field: CaptionField; readonly left: number | null };

export function CaptionHost({ editor }: { editor: Editor | null }) {
  const [open, setOpen] = useState<Open | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const show = (pos: number, field: CaptionField | undefined, left: number | null) => {
      const node = editor.isEditable ? editor.state.doc.nodeAt(pos) : null;
      if (!node || !isCaptionKind(node.type.name)) return;
      setOpen({ pos, node, field: field ?? captionFields(node)[0]!, left });
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.shiftKey || !editor.isEditable) return;
      const hit = captionAt(editor, event.target);
      if (hit) show(hit.pos, hit.field, event.clientX);
    };
    const onAsk = (event: Event) => {
      const { pos, field } = (event as CustomEvent<CaptionEventDetail>).detail;
      show(pos, field, null);
    };
    dom.addEventListener("click", onClick);
    dom.addEventListener(CAPTION_EVENT, onAsk);
    return () => { dom.removeEventListener("click", onClick); dom.removeEventListener(CAPTION_EVENT, onAsk); };
  }, [editor]);
  if (!editor || editor.isDestroyed || !open) return null;
  return <CaptionWindow key={`${open.pos}:${open.field}`} editor={editor} open={open} onClose={() => setOpen(null)} />;
}

function CaptionWindow({ editor, open, onClose }: { editor: Editor; open: Open; onClose: () => void }) {
  const kind = open.node.type.name as CaptionKind;
  const [values, setValues] = useState<CaptionValues>(() => captionValues(open.node));
  const [refused, setRefused] = useState(false);
  const [beside] = useState(fitsBesideText);
  const first = useRef<HTMLInputElement>(null);
  const anchor = useMemo(() => ({ current: editor.view.dom }), [editor]);
  useEffect(() => {
    if (!beside) return undefined;
    // The window is hidden until it is placed, and a hidden field takes no focus.
    const frame = requestAnimationFrame(() => first.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [beside]);
  useEscLayer(beside, onClose, { popover: true, returnTo: () => anchor.current });
  /** The fields are gone, so the caret goes back into the work; a click elsewhere has already put it where the student wants it. */
  const leave = () => { onClose(); requestAnimationFrame(() => { if (!editor.isDestroyed) editor.view.focus(); }); };
  const save = (then: () => void) => { if (saveCaption(editor, open, values)) then(); else setRefused(true); };
  const rect = useCallback(() => {
    const place = (captionPlace(editor, open.pos, open.field) ?? editor.view.dom).getBoundingClientRect();
    return open.left === null ? place : new DOMRect(open.left, place.y, 0, place.height);
  }, [editor, open]);
  const fields = <CaptionFields kind={kind} node={open.node} at={open.field} first={first} values={values} refused={refused}
    className={beside ? undefined : sheet.field}
    onChange={(field, value) => { setValues((old) => ({ ...old, [field]: value })); setRefused(false); }} onEnter={() => save(leave)} />;
  if (!beside) {
    return (
      <Dialog open sheet title={t.names[kind]} onClose={leave} initialFocus={first} error={refused ? t.refused : undefined}>
        {fields}
        <Foot cancel={t.cancel} onCancel={leave} label={t.keep} icon="Check" onPrimary={() => save(leave)} />
      </Dialog>
    );
  }
  return (
    // A click back into the work keeps the change, as in the window of a link.
    <Popover open anchor={anchor} getAnchorRect={rect} label={t.names[kind]} onClose={() => save(onClose)}>
      <div className={marks.pick}>
        <div className={marks.note}>
          {fields}
          {refused && <p role="alert">{t.refused}</p>}
        </div>
        <div className={marks.actions}>
          <Button size="small" onClick={() => save(leave)}>{t.keep}</Button>
          <Button size="small" tone="ghost" onClick={leave}>{t.cancel}</Button>
        </div>
      </div>
    </Popover>
  );
}

function CaptionFields({ kind, node, at, first, values, refused, className, onChange, onEnter }: {
  kind: CaptionKind;
  node: PmNode;
  /** The field that was clicked: it takes the focus. */
  at: CaptionField;
  first: RefObject<HTMLInputElement | null>;
  values: CaptionValues;
  refused: boolean;
  className: string | undefined;
  onChange: (field: CaptionField, value: string) => void;
  onEnter: () => void;
}) {
  const label = (field: CaptionField) => (field === "source" ? t.source : field === "alt" ? t.alt : t.title[kind]);
  return <>
    {captionFields(node).map((field) => (
      <label key={field} className={className}><span>{label(field)}</span>
        <input ref={field === at ? first : undefined} type="text" size={40} value={values[field] ?? ""} maxLength={captionLimit(field)} autoComplete="off"
          placeholder={field === "source" ? t.sourceHint : undefined} aria-invalid={refused || undefined}
          onChange={(event) => onChange(field, event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onEnter(); } }} /></label>
    ))}
    <small>{t.number}</small>
  </>;
}
