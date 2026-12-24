"use client";

// ED-OGL-4 "Dopuni mjesto": the text that stands in the place of the marked "[?]".
import { useRef, useState } from "react";

import { OglButton, OglField, OglFoot, OglModal, OglNote } from "../../../../../../src/components/editor/ogl-modal/OglModal";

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
    <OglModal title={fillHoleHr.title} onClose={onClose} initialFocus={first}>
      <OglField name={fillHoleHr.label}>
        <input ref={first} type="text" value={text} placeholder={fillHoleHr.placeholder} autoComplete="off"
          onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); go(); } }} /></OglField>
      <OglNote>{fillHoleHr.hint}</OglNote>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{fillHoleHr.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={go} disabled={text.trim() === ""}>{fillHoleHr.save}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
