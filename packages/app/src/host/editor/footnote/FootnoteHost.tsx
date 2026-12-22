"use client";

// WEB-2125: dijalozi Fusnota i Unakrsna poveznica u ljusci uređivača. Host ne
// dira dokument: shell daje povratne pozive koji primjenjuju izmjenu.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, Dialog, Popover } from "@ductura/ui";
import type { Node as PmNode } from "@tiptap/pm/model";

import { useEscLayer } from "@/components/editor/esc-layers";
import type { FootnotePreviewTarget } from "@/components/editor/footnotes/useV3EditorDialogs";
import { crossReferenceTargets, prepareFootnoteText } from "./footnote-model";
import { crossReferenceHr as cr, footnoteHr as t } from "./messages.hr";
import styles from "./FootnoteHost.module.css";
import ogl from "../shell/ogl-dialog.module.css";

type Note = { readonly number: number; readonly text: string };

export type FootnoteDialogHostProps = { onClose: () => void } & FootnotePreviewTarget & (
  | { mode: "insert"; onSave: (text: string) => boolean }
  | { mode: "read"; note: Note }
  | { mode: "edit"; note: Note; onSave: (text: string) => boolean; onRemove: () => boolean }
);

function FootnotePreview({ target, title, children }: {
  target: NonNullable<FootnotePreviewTarget["preview"]>; title: string; children: ReactNode;
}) {
  const anchor = useMemo(() => ({ current: target.anchor }), [target.anchor]);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => content.current?.focus({ preventScroll: true }), [anchor]);
  useEscLayer(true, target.onDismiss, { popover: true, returnTo: () => target.anchor });
  return createPortal(
    <Popover open anchor={anchor} label={title} onClose={target.onDismiss}>
      <div ref={content} tabIndex={-1} className={styles.preview}>
        <p><strong>{title}</strong></p>
        {children}
      </div>
    </Popover>,
    document.body,
  );
}

export function FootnoteDialogHost(props: FootnoteDialogHostProps) {
  const note = props.mode === "insert" ? null : props.note;
  const [editing, setEditing] = useState(props.mode === "insert");
  const [text, setText] = useState(note?.text ?? "");
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  const showField = props.mode !== "read" && editing;
  const prepared = showField ? prepareFootnoteText(text) : null;
  const finish = (applied: boolean) => (applied ? props.onClose() : setError(t.unavailable));
  const title = note ? `${t.title} ${note.number}` : t.title;
  const edit = () => { setText(note?.text ?? ""); setError(undefined); setEditing(true); };

  if (!showField && note && props.preview) {
    return <FootnotePreview target={props.preview} title={title}>
      <p className={styles.note}>{note.text || <em>{t.empty}</em>}</p>
      {props.mode === "edit" && <div className={styles.actions}>
        <Button size="small" tone="secondary" onClick={edit}>{t.edit}</Button>
        <Button size="small" tone="ghost" onClick={() => finish(props.onRemove())}>{t.remove}</Button>
      </div>}
      {error && <p role="alert">{error}</p>}
    </FootnotePreview>;
  }

  return (
    <Dialog open sheet initialFocus={field} title={showField ? t.title : title} error={error} onClose={props.onClose}
      actions={<>
        {showField && <Button tone="quiet" onClick={props.onClose}>{t.cancel}</Button>}
        {showField &&
          <Button disabled={prepared === null || (props.mode === "insert" && prepared === "")}
            onClick={() => {
              if (prepared === null) return;
              if (prepared !== "") finish(props.onSave(prepared));
              else if (props.mode === "edit") finish(props.onRemove());
            }}>
            {props.mode === "insert" ? t.insert : prepared === "" ? t.remove : t.save}
          </Button>}
        {props.mode === "edit" && !showField && <>
          <Button tone="quiet" onClick={() => finish(props.onRemove())}>{t.remove}</Button>
          <Button onClick={edit}>{t.edit}</Button>
        </>}
      </>}>
      {showField
        ? <label className={ogl.field}><span>{t.text}</span>
            <textarea ref={field} rows={4} value={text} aria-invalid={prepared === null || undefined}
              onChange={(event) => { setText(event.target.value); setError(undefined); }} />
            {prepared === null && <small className={ogl.error}>{t.invalidText}</small>}</label>
        : <p className={styles.note}>{note?.text || t.empty}</p>}
    </Dialog>
  );
}

export type CrossReferenceDialogHostProps = { document: PmNode; onClose: () => void } & (
  | { mode: "insert"; onInsert: (targetId: string) => boolean }
  | { mode: "read"; targetId: string; onFollow: (targetId: string) => void; onRemove?: () => boolean }
);

export function CrossReferenceDialogHost(props: CrossReferenceDialogHostProps) {
  const [selection, setSelection] = useState("");
  const [error, setError] = useState<string>();
  const targets = crossReferenceTargets(props.document);
  const selectedId = props.mode === "insert" ? selection : props.targetId;
  const target = targets.find((c) => c.id === selectedId);
  const remove = props.mode === "read" ? props.onRemove : undefined;
  const finish = (applied: boolean) => (applied ? props.onClose() : setError(cr.unavailable));

  return (
    <Dialog open sheet title={cr.title} error={error} onClose={props.onClose} actions={<>
      {props.mode === "insert"
        ? <Button disabled={!target} onClick={() => { if (target) finish(props.onInsert(target.id)); }}>{cr.insert}</Button>
        : <>
            {remove && <Button tone="quiet" onClick={() => finish(remove())}>{cr.remove}</Button>}
            {target && <Button onClick={() => props.onFollow(target.id)}>{cr.follow}</Button>}
          </>}
    </>}>
      {props.mode === "read"
        ? <p>{target ? target.label : cr.missing}</p>
        : targets.length === 0
          ? <p>{cr.empty}</p>
          : <>
              <label className={ogl.field}><span>{cr.target}</span>
                <select value={target ? selectedId : ""} onChange={(event) => { setSelection(event.target.value); setError(undefined); }}>
                  <option value="">{cr.choose}</option>
                  {targets.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
                <small className={ogl.note}>{cr.hint}</small></label>
              <p className={ogl.note}>{cr.displaysUnavailable}</p>
            </>}
    </Dialog>
  );
}
