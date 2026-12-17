"use client";

// ED-127: the address of a link on the selected text (the prototype's acLink prompt, as a dialog).
// ED-OGL-4: the sample's sheet and field look, its "Tekst" field and, on a link, "Ukloni poveznicu".
import { Button, Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { linkHr } from "./messages.hr";

export function LinkDialog({ initial, initialText, onSave, onRemove, onClose }: {
  initial: string;
  /** The text of the link: the selection, or empty when nothing is selected. */
  initialText: string;
  /** False when the address was refused; the dialog stays open and says so. */
  onSave: (href: string, text: string) => boolean;
  /** Given only when the caret is on a link: takes the link off and keeps its text. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [href, setHref] = useState(initial);
  const [text, setText] = useState(initialText);
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const ready = href.trim() !== "" && text.trim() !== "";
  const save = () => { if (ready && !onSave(href, text)) setRefused(true); };
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); save(); } };
  return (
    <Dialog open sheet title={linkHr.title} onClose={onClose} initialFocus={first}
      actions={<>
        {onRemove && <Button tone="quiet" onClick={onRemove}>{linkHr.remove}</Button>}
        <Button tone="quiet" onClick={onClose}>{linkHr.cancel}</Button>
        <Button disabled={!ready} onClick={save}>{linkHr.save}</Button>
      </>}>
      <label className={styles.field}><span>{linkHr.address}</span>
        <input ref={first} type="url" inputMode="url" value={href} placeholder={linkHr.placeholder} autoComplete="off" spellCheck={false}
          aria-invalid={refused || undefined}
          onChange={(event) => { setHref(event.target.value); setRefused(false); }} onKeyDown={onEnter} />
        <small className={refused ? styles.error : styles.note}>{refused ? linkHr.invalid : linkHr.hint}</small></label>
      <label className={styles.field}><span>{linkHr.text}</span>
        <input type="text" value={text} autoComplete="off" onChange={(event) => { setText(event.target.value); setRefused(false); }} onKeyDown={onEnter} />
        <small className={styles.note}>{linkHr.textHint}</small></label>
    </Dialog>
  );
}
