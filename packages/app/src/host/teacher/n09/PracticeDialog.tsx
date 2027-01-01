"use client";

import { memo, useId, useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { flushSync } from "react-dom";
import type { PracticeMoment } from "./practice-moments";
import { PracticeTimer } from "./PracticeTimer";
import { KindIcon } from "./KindIcon";
import { ReplayDialog } from "./ReplayDialog";
import { Text } from "./Stage";
import { practiceMessages as t } from "./practice.messages.hr";
import styles from "./Practice.module.css";

export type PracticeSheet = Pick<ComponentProps<typeof Text>, "nodes" | "sources">;
type Format = Pick<ComponentProps<typeof Text>, "format">;

const NONE: ReadonlyMap<never, never> = new Map<never, never>();

// Drawn once: the student types into these elements, so React must not draw them again.
// A new step or a restore mounts a new one through the key on the field.
const Copy = memo(function Copy({ sheet, format }: { sheet: PracticeSheet; format: Format }) {
  return <Text {...format} {...sheet} whole notesAtFoot edits={NONE} origins={NONE} pasteNow={false} />;
}, () => true);

export function PracticeDialog({ step, sheet, format = {}, moments, readStep, onClose }: {
  step: number; sheet: PracticeSheet; format?: Format; moments: () => readonly PracticeMoment[];
  readStep: (step: number) => PracticeSheet | null; onClose: () => void }) {
  const note = useId();
  const field = useRef<HTMLDivElement>(null);
  const [chosen, choose] = useState(step);
  const [done, setDone] = useState<ReadonlySet<number>>(() => new Set());
  const [edited, setEdited] = useState(false);
  const [current, setCurrent] = useState(sheet);
  const [restored, setRestored] = useState(0);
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
  // Only the field owns the edits. Closing it before the page is cached discards them.
  useLayoutEffect(() => {
    const discard = () => flushSync(onClose);
    window.addEventListener("pagehide", discard);
    return () => window.removeEventListener("pagehide", discard);
  }, [onClose]);
  // A copy that is gone from the page keeps no words of the student's.
  useLayoutEffect(() => {
    const copy = field.current!;
    return () => queueMicrotask(() => { if (!copy.isConnected) copy.textContent = ""; });
  }, [chosen, restored]);

  return (
    <ReplayDialog id="rp-practice" title={t.title(chosen)} onClose={onClose} initialFocus={field} unsaved={edited} sheet>
      <div className={styles.body}>
        <p id={note}>{t.note}</p>
        <details><summary>{t.omits}</summary><p>{t.omitted}</p></details>
        <div className={styles.examples}>
          <label className={styles.choice}>{t.moments}{" "}
            <span className={styles.picker}><select ref={picker} value={chosen} disabled={edited} onChange={event => {
              const next = Number(event.currentTarget.value);
              const value = next === step ? sheet : readStep(next);
              setUnavailable(value === null);
              if (value !== null) { choose(next); setCurrent(value); }
            }}>
              {options.map(m => <option key={m.id} value={m.step}>{t.moment(m.step, m.kind, done.has(m.step))}</option>)}
            </select><KindIcon name="chevron" size={16} /></span>
          </label>
        </div>
        {unavailable && <p role="status">{t.unavailable}</p>}
        {edited && options.length > 1 && <div className="izb">
          <button type="button" onClick={() => { setRestored(restored + 1); restoreFocus.current = true; setEdited(false); }}>{t.restore}</button>
        </div>}
        <div key={`${chosen}-${restored}`} ref={field} role="textbox" aria-multiline="true" tabIndex={0} contentEditable suppressContentEditableWarning
          aria-label={t.label} aria-describedby={note} spellCheck={false} onInput={() => setEdited(true)} className={styles.field}>
          <Copy sheet={current} format={format} />
        </div>
        <label className={`post ${styles.done}`} key={chosen + "-done"}>{t.done(chosen)}<input type="checkbox" checked={done.has(chosen)}
          onChange={event => {
            const next = new Set(done);
            if (event.currentTarget.checked) next.add(chosen);
            else next.delete(chosen);
            setDone(next);
          }} /></label>
        <PracticeTimer key={"timer-" + chosen} />
        <button type="button" className={styles.close} onClick={onClose}><KindIcon name="close" />{t.close}</button>
      </div>
    </ReplayDialog>
  );
}
