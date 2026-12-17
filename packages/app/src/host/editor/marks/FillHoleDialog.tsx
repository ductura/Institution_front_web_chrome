"use client";

// ED-OGL-4 "Dopuni mjesto": the text that stands in the place of the marked "[?]".
import { Dialog } from "@ductura/ui";
import { useRef, useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { Foot, Note } from "../shell/sample-parts";

export const fillHoleHr = {
  menu: "Dopuni mjesto",
  title: "Dopuni mjesto",
  label: "Što dolazi na označeno mjesto?",
  placeholder: "Upišite tekst",
  hint: "Zamjenjuje oznaku [?] na kojoj je kursor, ili prvu iduću. Bilješka uz mjesto se briše.",
  save: "Potvrdi",
  cancel: "Odustani",
  done: "Mjesto je dopunjeno.",
  none: "U radu nema označenog mjesta za dopunu.",
} as const;

export function FillHoleDialog({ onSave, onClose }: { onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const go = () => { if (text.trim() !== "") onSave(text); };
  return (
    <Dialog open sheet title={fillHoleHr.title} onClose={onClose} initialFocus={first}>
      <label className={styles.field}><span>{fillHoleHr.label}</span>
        <input ref={first} type="text" value={text} placeholder={fillHoleHr.placeholder} autoComplete="off"
          onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); go(); } }} /></label>
      <Note>{fillHoleHr.hint}</Note>
      <Foot cancel={fillHoleHr.cancel} onCancel={onClose} label={fillHoleHr.save} icon="Check" onPrimary={go} disabled={text.trim() === ""} />
    </Dialog>
  );
}
