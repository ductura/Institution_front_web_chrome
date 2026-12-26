"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { PracticeMoment } from "./practice-moments";
import { PracticeTimer } from "./PracticeTimer";
import { KindIcon } from "./KindIcon";
import { ReplayDialog } from "./ReplayDialog";
import { practiceMessages as t } from "./practice.messages.hr";

export function PracticeDialog({ step, text, moments, readStep, onClose }: {
  step: number; text: string; moments: () => readonly PracticeMoment[]; readStep: (step: number) => string | null; onClose: () => void }) {
  const note = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [chosen, choose] = useState(step);
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  const [edited, setEdited] = useState(false);
  const [current, setCurrent] = useState(text);
  const [unavailable, setUnavailable] = useState(false);
  const picker = useRef<HTMLSelectElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (!edited && restoreFocus.current) { restoreFocus.current = false; picker.current?.focus(); }
  }, [edited]);
  // A late submission history must never replace a selected example under an open copy.
  const [options] = useState(() => {
    const list = moments();
    return list.some(m => m.step === step) ? list : [...list, { step, kind: "current" as const, id: "current" }];
  });
  // Only the field owns the edits. Clear them even if the browser keeps this page in its back-forward cache.
  useLayoutEffect(() => {
    const input = field.current!;
    input.value = current;
    const discard = () => { input.value = ""; onClose(); };
    window.addEventListener("pagehide", discard);
    return () => {
      window.removeEventListener("pagehide", discard);
      input.value = "";
    };
  }, [current, chosen, onClose]);

  return (
    <ReplayDialog id="rp-practice" title={t.title(chosen)} onClose={onClose} initialFocus={field} sheet>
      <p id={note}>{t.note}</p>
      <div className="post">
        <label>{t.moments}{" "}
          <select ref={picker} value={chosen} disabled={edited} onChange={event => {
            const next = Number(event.currentTarget.value);
            const value = next === step ? text : readStep(next);
            setUnavailable(value === null);
            if (value !== null) { choose(next); setCurrent(value); }
          }}>
            {options.map(m => <option key={m.id} value={m.step}>{t.moment(m.step, m.kind, done.has(m.step))}</option>)}
          </select>
        </label>
      </div>
      {unavailable && <p role="status">{t.unavailable}</p>}
      {edited && options.length > 1 && <div className="izb">
        <button type="button" onClick={() => { field.current!.value = current; restoreFocus.current = true; setEdited(false); }}>{t.restore}</button>
      </div>}
      <textarea key={chosen} ref={field} onInput={event => setEdited(event.currentTarget.value !== current)} aria-label={t.label} aria-describedby={note} autoComplete="off" spellCheck={false}
        style={{ width: "100%", height: "24dvh", marginBlock: "0.75rem", padding: "1rem", font: "1.125rem/1.6 var(--rp-serif)", color: "var(--text)", background: "var(--field)", border: "1px solid var(--line2)", borderRadius: 7 }} />
      <label className="post" key={chosen + "-done"}>{t.done(chosen)}<input type="checkbox" checked={done.has(chosen)}
        onChange={event => {
          const next = new Set(done);
          if (event.currentTarget.checked) next.add(chosen);
          else next.delete(chosen);
          setDone(next);
        }} /></label>
      <PracticeTimer key={"timer-" + chosen} />
      <button type="button" className="red" onClick={onClose}><span className="ik"><KindIcon name="close" /></span><b>{t.close}</b></button>
    </ReplayDialog>
  );
}
