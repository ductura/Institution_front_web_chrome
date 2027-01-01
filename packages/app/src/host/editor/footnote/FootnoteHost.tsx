"use client";

// WEB-2125: dijalozi Fusnota i Unakrsna poveznica u ljusci uređivača. Host ne
// dira dokument: shell daje povratne pozive koji primjenjuju izmjenu.
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button, Dialog, Popover } from "@ductura/ui";
import type { Node as PmNode } from "@tiptap/pm/model";

import { useEscLayer } from "@/components/editor/esc-layers";
import type { FootnotePreviewTarget } from "@/components/editor/footnotes/useV3EditorDialogs";
import { useNoteField } from "@/components/editor/footnotes/use-note-field";
import type { FieldSource } from "@/editor";
import type { FootnoteContentNode } from "../../../../../editor-core/src/document/document/schema.ts";
import { fitsBesideText } from "../marks/beside-text";
import { crossReferenceTargets, prepareFootnoteText } from "./footnote-model";
import { FormattedNoteField, useFormattedNote } from "./FormattedNote";
import { crossReferenceHr as cr, footnoteHr as t } from "./messages.hr";
import styles from "./FootnoteHost.module.css";
import ogl from "../shell/ogl-dialog.module.css";

/** `words`: the note as it reads when it holds formatted text or a citation; `content` is what it holds then. */
type Note = { readonly number: number; readonly text: string; readonly words?: ReactNode; readonly content?: readonly FootnoteContentNode[] | null };

/** `content` is left out by the plain field; the formatted one (`formatting`) gives it, null when no text carries a mark. */
type Save = (text: string, from: FieldSource | null, content?: FootnoteContentNode[] | null) => boolean;

export type FootnoteDialogHostProps = { onClose: () => void; formatting?: boolean } & FootnotePreviewTarget & (
  | { mode: "insert"; onSave: Save }
  | { mode: "read"; note: Note }
  | { mode: "edit"; note: Note; onSave: Save; onRemove: () => boolean }
);

/** Esc leaves the note as it was; a click outside is `onLeave`. */
function FootnotePreview({ target, title, focus, onLeave = target.onDismiss, children }: {
  target: NonNullable<FootnotePreviewTarget["preview"]>; title: string; children: ReactNode;
  focus?: RefObject<HTMLElement | null>; onLeave?: () => void;
}) {
  const anchor = useMemo(() => ({ current: target.anchor }), [target.anchor]);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The window is hidden until it is placed, and a hidden field takes no focus.
    const frame = requestAnimationFrame(() => (focus ?? content).current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [anchor, focus]);
  useEscLayer(true, target.onDismiss, { popover: true, returnTo: () => target.anchor });
  return createPortal(
    <Popover open anchor={anchor} label={title} onClose={onLeave}>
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
  const [editing, setEditing] = useState(props.mode === "insert" || props.preview?.edit === true);
  const [text, setText] = useState(note?.text ?? "");
  const [error, setError] = useState<string>();
  const plain = useNoteField(text);
  const formatting = props.formatting === true;
  const rich = useFormattedNote(note?.content ?? note?.text ?? "", () => setError(undefined));
  // A citation is written from the list of sources, which this field does not do yet.
  const locked = note?.words !== undefined && !(formatting && note.content?.every((node) => node.type === "text"));
  const showField = props.mode !== "read" && editing && !locked;
  const prepared = !showField ? null : formatting ? rich.note?.text ?? null : prepareFootnoteText(text);
  const written = formatting ? { element: rich.element, whole: rich.whole } : plain;
  const unchanged = prepared === note?.text && (!formatting || JSON.stringify(rich.note?.content ?? null) === JSON.stringify(note?.content ?? null));
  const save = (onSave: Save, value: string) => (formatting ? onSave(value, written.whole(), rich.note?.content ?? null) : onSave(value, written.whole()));
  const finish = (applied: boolean) => (applied ? props.onClose() : setError(t.unavailable));
  const title = note ? `${t.title} ${note.number}` : t.title;
  const edit = () => {
    setText(note?.text ?? "");
    plain.restart(note?.text ?? "");
    rich.restart(note?.content ?? note?.text ?? "");
    setError(undefined);
    setEditing(true);
  };
  const textarea = formatting
    ? <FormattedNoteField note={rich} />
    : <label className={ogl.field}><span>{t.text}</span>
        <textarea data-work-text="" rows={4} value={text} aria-invalid={prepared === null || undefined} {...plain.events}
          onChange={(event) => { setText(event.target.value); setError(undefined); }} />
        {prepared === null && <small className={ogl.error}>{t.invalidText}</small>}</label>;

  if (!showField && note && props.preview) {
    return <FootnotePreview target={props.preview} title={title}>
      <p className={styles.note}>{note.words ?? (note.text || <em>{t.empty}</em>)}</p>
      {locked && props.mode === "edit" && <p>{t.formatted}</p>}
      {props.mode === "edit" && <div className={styles.actions}>
        {!locked && <Button size="small" tone="secondary" onClick={edit}>{t.edit}</Button>}
        <Button size="small" tone="ghost" onClick={() => finish(props.onRemove())}>{t.remove}</Button>
      </div>}
      {error && <p role="alert">{error}</p>}
    </FootnotePreview>;
  }

  // ED-POB-96: the text changes in the same small window, beside the mark. A click back into the work keeps what was
  // written; an emptied note is taken out only by its button.
  if (showField && props.mode === "edit" && props.preview && fitsBesideText()) {
    const { preview, onSave, onRemove } = props;
    const leave = () => {
      if (prepared === null) return;
      if (prepared === "" || unchanged || save(onSave, prepared)) preview.onDismiss();
      else setError(t.unavailable);
    };
    return <FootnotePreview key="edit" target={preview} title={title} focus={written.element} onLeave={leave}>
      {textarea}
      <div className={styles.actions}>
        <Button size="small" disabled={prepared === null}
          onClick={() => { if (prepared !== null) finish(prepared === "" ? onRemove() : unchanged || save(onSave, prepared)); }}>
          {prepared === "" ? t.remove : t.save}
        </Button>
        <Button size="small" tone="ghost" onClick={props.onClose}>{t.cancel}</Button>
      </div>
      {error && <p role="alert">{error}</p>}
    </FootnotePreview>;
  }

  return (
    <Dialog open sheet initialFocus={written.element} title={showField ? t.title : title} error={error} onClose={props.onClose}
      actions={<>
        {showField && <Button tone="quiet" onClick={props.onClose}>{t.cancel}</Button>}
        {showField &&
          <Button disabled={prepared === null || (props.mode === "insert" && prepared === "")}
            onClick={() => {
              if (prepared === null) return;
              if (prepared !== "") finish(save(props.onSave, prepared));
              else if (props.mode === "edit") finish(props.onRemove());
            }}>
            {props.mode === "insert" ? t.insert : prepared === "" ? t.remove : t.save}
          </Button>}
        {props.mode === "edit" && !showField && <>
          <Button tone="quiet" onClick={() => finish(props.onRemove())}>{t.remove}</Button>
          {!locked && <Button onClick={edit}>{t.edit}</Button>}
        </>}
      </>}>
      {showField
        ? textarea
        : <>
            <p className={styles.note}>{note?.words ?? (note?.text || t.empty)}</p>
            {locked && props.mode === "edit" && <p>{t.formatted}</p>}
          </>}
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
