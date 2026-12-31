"use client";

// ED-POB-94: a click on the caption or the source of a table, a picture or a listing opens its fields beside that place;
// on a phone they open as a sheet, above the keyboard (as the other windows of ED-POB-96).
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Button, Dialog, Popover } from "@ductura/ui";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { jumpTo } from "@/components/editor/crossref/jump-trail";
import { useEscLayer } from "@/components/editor/esc-layers";
import { CAPTION_EDIT } from "../../../../../editor-core/src/editor/table-view";
import { figureMentions, type FigureMention } from "@/editor/figure-mentions";
import { fitsBesideText } from "../marks/beside-text";
import marks from "../marks/Marks.module.css";
import { Foot } from "../shell/sample-parts";
import sheet from "../shell/ogl-dialog.module.css";
import {
  CAPTION_EVENT, captionAt, captionFields, captionLimit, captionPlace, captionValues, isCaptionKind, isSheetCleared, saveCaption,
  type CaptionEventDetail, type CaptionField, type CaptionKind, type CaptionValues,
} from "./caption-edit";
import { isInlineField, writeCaptionInPlace } from "./caption-inline";
import { captionHr as t } from "./messages.hr";
import "./caption.css";
import "../table/table-sheet.css";

type Open = {
  readonly pos: number; readonly node: PmNode; readonly field: CaptionField; readonly left: number | null;
  /** Written on the sheet and refused by the document: the window opens with it and says why. */
  readonly refused?: CaptionValues;
};

export function CaptionHost({ editor }: { editor: Editor | null }) {
  const [open, setOpen] = useState<Open | null>(null);
  /** Refused words live only in their window: the click that brought it up must not open another over it. */
  const holds = useRef(false);
  const close = () => { holds.current = false; setOpen(null); };
  useEffect(() => {
    if (!editor || editor.isDestroyed) return undefined;
    const dom = editor.view.dom;
    const show = (pos: number, field: CaptionField | undefined, left: number | null, at: { x: number; y: number } | null = null) => {
      const node = editor.isEditable && !holds.current ? editor.state.doc.nodeAt(pos) : null;
      if (!node || !isCaptionKind(node.type.name)) return;
      // A drawn title or source is written on the sheet; the window is for the rest (a description, the mentions).
      if (field && isInlineField(node, field) && writeCaptionInPlace(editor, pos, field, at, (refused, where, table) => { holds.current = true; setOpen({ pos: where, node: table, field, left, refused }); })) return;
      setOpen({ pos, node, field: field ?? captionFields(node)[0]!, left });
    };
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.shiftKey || !editor.isEditable) return;
      if (event.target instanceof Element && event.target.closest(`[${CAPTION_EDIT}]`)) return;
      const hit = captionAt(editor, event.target);
      if (hit) show(hit.pos, hit.field, event.clientX, { x: event.clientX, y: event.clientY });
    };
    const onAsk = (event: Event) => {
      const { pos, field } = (event as CustomEvent<CaptionEventDetail>).detail;
      show(pos, field, null);
    };
    const onTransaction = () => { if (isSheetCleared(editor)) { holds.current = false; setOpen(null); } };
    editor.on("transaction", onTransaction);
    dom.addEventListener("click", onClick);
    dom.addEventListener(CAPTION_EVENT, onAsk);
    return () => { editor.off("transaction", onTransaction); dom.removeEventListener("click", onClick); dom.removeEventListener(CAPTION_EVENT, onAsk); };
  }, [editor]);
  if (!editor || editor.isDestroyed || !open) return null;
  return <CaptionWindow key={`${open.pos}:${open.field}:${open.refused ? "refused" : ""}`} editor={editor} open={open} onClose={close} />;
}

function CaptionWindow({ editor, open, onClose }: { editor: Editor; open: Open; onClose: () => void }) {
  const kind = open.node.type.name as CaptionKind;
  const [values, setValues] = useState<CaptionValues>(() => open.refused ?? captionValues(open.node));
  const [refused, setRefused] = useState(open.refused !== undefined);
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
    const block = editor.view.nodeDOM(open.pos);
    // Opened from the bar, the window stands under the whole table, not over its cells (unless the table is a tall one).
    const whole = open.left === null && kind === "table" && block instanceof HTMLElement && block.getBoundingClientRect().height < innerHeight / 2;
    const place = (whole ? block : captionPlace(editor, open.pos, open.field) ?? editor.view.dom).getBoundingClientRect();
    return open.left === null ? place : new DOMRect(open.left, place.y, 0, place.height);
  }, [editor, open, kind]);
  const fields = <CaptionFields kind={kind} node={open.node} at={open.field} first={first} values={values} refused={refused}
    className={beside ? undefined : sheet.field}
    onChange={(field, value) => { setValues((old) => ({ ...old, [field]: value })); setRefused(false); }} onEnter={() => save(leave)} />;
  const mentions = <Mentions editor={editor} pos={open.pos} kind={kind} className={beside ? marks.note : "caption-mentions"}
    onGo={(to) => save(() => { onClose(); jumpTo(editor, to, open.pos); })} />;
  if (!beside) {
    return (
      <Dialog open sheet title={t.names[kind]} onClose={leave} initialFocus={first} error={refused ? t.refused : undefined}>
        {fields}
        {mentions}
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
        {mentions}
        <div className={marks.actions}>
          <Button size="small" onClick={() => save(leave)}>{t.keep}</Button>
          <Button size="small" tone="ghost" onClick={leave}>{t.cancel}</Button>
        </div>
      </div>
    </Popover>
  );
}

/** ED-POB-128: where the text mentions this table or picture; a click leads there, and "Natrag na mjesto prije skoka" brings the student back. */
function Mentions({ editor, pos, kind, className, onGo }: { editor: Editor; pos: number; kind: CaptionKind; className: string | undefined; onGo: (pos: number) => void }) {
  const found = useMemo(() => figureMentions(editor.state.doc, pos), [editor, pos]);
  if (found === null || kind === "codeBlock") return null;
  if (found.length === 0) return <div className={className} data-caption-mentions=""><p>{t.unmentioned[kind]}</p></div>;
  const chapterOf = ({ chapter }: FigureMention) => (chapter ? `${chapter.number} ${chapter.title}`.trim() : t.beforeChapters);
  const names = found.map(chapterOf);
  return (
    <div className={className} data-caption-mentions="">
      {found.every((mention) => mention.aside) && <p>{t.onlyAside[kind]}</p>}
      <p id="caption-mentions">{t.mentions}</p>
      <ul aria-labelledby="caption-mentions">
        {found.map((mention, index) => (
          <li key={mention.from}><button type="button" className={marks.lnk} onClick={() => onGo(mention.from)}>
            {t.place(names[index]!, names.slice(0, index + 1).filter((name) => name === names[index]).length)}
          </button></li>
        ))}
      </ul>
    </div>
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
        <input ref={field === at ? first : undefined} data-work-text="" type="text" size={40} value={values[field] ?? ""} maxLength={captionLimit(field)} autoComplete="off"
          placeholder={field === "source" ? t.sourceHint : undefined} aria-invalid={refused || undefined}
          onChange={(event) => onChange(field, event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onEnter(); } }} /></label>
    ))}
    <small>{t.number}</small>
  </>;
}
