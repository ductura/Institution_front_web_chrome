"use client";

// ED-OGL-4 "Dopuni mjesto": the text that stands in the place of the marked "[?]".
import { Button, Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";

export const fillHoleHr = {
  menu: "Dopuni mjesto",
  title: "Dopuni mjesto",
  label: "Što dolazi na označeno mjesto?",
  placeholder: "Upišite tekst",
  hint: "Zamjenjuje oznaku [?] na kojoj je kursor, ili prvu iduću. Bilješka uz mjesto se briše.",
  save: "Dopuni",
  cancel: "Odustani",
  done: "Mjesto je dopunjeno.",
  none: "U radu nema označenog mjesta za dopunu.",
} as const;

export function FillHoleDialog({ onSave, onClose }: { onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const go = () => { if (text.trim() !== "") onSave(text); };
  return (
    <Dialog open sheet title={fillHoleHr.title} onClose={onClose} initialFocus={first}
      actions={<>
        <Button tone="quiet" onClick={onClose}>{fillHoleHr.cancel}</Button>
        <Button disabled={text.trim() === ""} onClick={go}>{fillHoleHr.save}</Button>
      </>}>
      <label className={styles.field}><span>{fillHoleHr.label}</span>
        <input ref={first} type="text" value={text} placeholder={fillHoleHr.placeholder} autoComplete="off"
          onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); go(); } }} />
        <small className={styles.note}>{fillHoleHr.hint}</small></label>
    </Dialog>
  );
}
