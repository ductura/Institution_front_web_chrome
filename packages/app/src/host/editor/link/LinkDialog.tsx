"use client";

// ED-127: the address of a link on the selected text (the prototype's acLink prompt, as a dialog).
// ED-OGL-4: the sample's sheet and field look, its "Tekst" field and, on a link, "Ukloni poveznicu".
// 2.104: an empty "Tekst" takes the address, as in the sample.
import { Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { Foot, Quiet } from "../shell/sample-parts";
import { linkHr } from "./messages.hr";

export function LinkDialog({ initial, initialText, onSave, onRemove, onClose }: {
  initial: string;
  /** The text of the link: the selection, or empty when nothing is selected. */
  initialText: string;
  /** False for an invalid address or "stale" for a changed document; the dialog stays open and says so. */
  onSave: (href: string, text: string) => boolean | "stale" | "refused";
  /** Given only when the caret is on a link: takes the link off and keeps its text. */
  onRemove?: () => true | "stale" | "refused";
  onClose: () => void;
}) {
  const [href, setHref] = useState(initial);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string>();
  const first = useRef<HTMLInputElement>(null);
  const ready = href.trim() !== "";
  const save = () => {
    if (!ready) return;
    const result = onSave(href, text.trim() === "" ? href.trim() : text);
    if (result !== true) setError(result === false ? linkHr.invalid : linkHr[result]);
  };
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); save(); } };
  return (
    <Dialog open sheet title={linkHr.title} onClose={onClose} initialFocus={first} error={error}>
      <label className={styles.field}><span>{linkHr.address}</span>
        <input ref={first} type="url" inputMode="url" value={href} placeholder={linkHr.placeholder} autoComplete="off" spellCheck={false}
          aria-invalid={error === linkHr.invalid || undefined}
          onChange={(event) => { setHref(event.target.value); setError(undefined); }} onKeyDown={onEnter} /></label>
      <label className={styles.field}><span>{linkHr.text}</span>
        <input type="text" value={text} autoComplete="off" onChange={(event) => { setText(event.target.value); setError(undefined); }} onKeyDown={onEnter} /></label>
      <Foot cancel={linkHr.cancel} onCancel={onClose} label={linkHr.save} icon="Link" onPrimary={save} disabled={!ready}
        extra={onRemove ? <Quiet icon="Unlink2" onClick={() => {
          const result = onRemove();
          if (result !== true) setError(linkHr[result]);
        }}>{linkHr.remove}</Quiet> : undefined} />
    </Dialog>
  );
}
