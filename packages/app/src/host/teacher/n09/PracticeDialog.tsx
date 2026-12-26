"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { KindIcon } from "./KindIcon";
import { ReplayDialog } from "./ReplayDialog";
import { practiceMessages as t } from "./practice.messages.hr";

export function PracticeDialog({ step, text, onClose }: { step: number; text: string; onClose: () => void }) {
  const note = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  // Only the field owns the edits. Clear them even if the browser keeps this page in its back-forward cache.
  useLayoutEffect(() => {
    const input = field.current!;
    input.value = text;
    const discard = () => { input.value = ""; onClose(); };
    window.addEventListener("pagehide", discard);
    return () => {
      window.removeEventListener("pagehide", discard);
      input.value = "";
    };
  }, [text, onClose]);

  return (
    <ReplayDialog id="rp-practice" title={t.title(step)} onClose={onClose} initialFocus={field} sheet>
      <p id={note}>{t.note}</p>
      <textarea ref={field} aria-label={t.label} aria-describedby={note} autoComplete="off" spellCheck={false}
        style={{ width: "100%", height: "45dvh", padding: "1rem", font: "1.125rem/1.6 var(--rp-serif)", color: "var(--text)", background: "var(--field)", border: "1px solid var(--line2)", borderRadius: 7 }} />
      <button type="button" className="red" onClick={onClose}><span className="ik"><KindIcon name="close" /></span><b>{t.close}</b></button>
    </ReplayDialog>
  );
}
