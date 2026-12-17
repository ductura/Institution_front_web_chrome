"use client";

// ED-127: the address of a link on the selected text (the prototype's acLink prompt, as a dialog).
// ED-OGL-4: the sample's sheet and field look.
import { Button, Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { linkHr } from "./messages.hr";

export function LinkDialog({ initial, onSave, onClose }: {
  initial: string;
  /** False when the address was refused; the dialog stays open and says so. */
  onSave: (href: string) => boolean;
  onClose: () => void;
}) {
  const [href, setHref] = useState(initial);
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const save = () => { if (!onSave(href)) setRefused(true); };
  return (
    <Dialog open sheet title={linkHr.title} onClose={onClose} initialFocus={first}
      actions={<>
        <Button tone="quiet" onClick={onClose}>{linkHr.cancel}</Button>
        <Button disabled={href.trim() === ""} onClick={save}>{linkHr.save}</Button>
      </>}>
      <label className={styles.field}><span>{linkHr.address}</span>
        <input ref={first} type="url" inputMode="url" value={href} placeholder={linkHr.placeholder} autoComplete="off" spellCheck={false}
          aria-invalid={refused || undefined}
          onChange={(event) => { setHref(event.target.value); setRefused(false); }}
          onKeyDown={(event) => { if (event.key === "Enter" && href.trim() !== "") { event.preventDefault(); save(); } }} />
        <small className={refused ? styles.error : styles.note}>{refused ? linkHr.invalid : linkHr.hint}</small></label>
    </Dialog>
  );
}
