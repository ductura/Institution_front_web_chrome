"use client";

// "Rad bez jednog umetka" (R-43): in the window of a paragraph the reader chooses an insertion, and the replay's own sheet
// is drawn without it, above a line that says the picture is imagined.
import { useEffect, useMemo, useRef, useState } from "react";

import { shorten } from "./display";
import bar from "./Hunt.module.css";
import styles from "./SentenceTrail.module.css";
import type { TextLineage } from "./text-lineage";
import { insertsIn } from "./without";
import { withoutMessages as t } from "./without.messages.hr";

/** Nothing at all when no insertion in the paragraph is long enough to be left out. */
export function WithoutChoice({ lineage, id, onPick }: { lineage: TextLineage; id: string; onPick: (change: number) => void }) {
  const [open, setOpen] = useState(false);
  const inserts = useMemo(() => insertsIn(lineage, id), [lineage, id]);
  if (inserts.length === 0) return null;
  return (
    <div className={styles.trail} data-without="">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{t.open}</button>
      {open && inserts.map(({ change, text }) => (
        <button type="button" key={change} onClick={() => onPick(change)}>{t.item(change, shorten(text, 72))}</button>
      ))}
    </div>
  );
}

/** PRIJEDLOG, R-43: the line that stands under the sheet for as long as the imagined picture is on it. */
export function WithoutBar({ change, onBack }: { change: number; onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    document.querySelector("[data-rp-window] del[data-diff]:empty")?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <section className={bar.hunt} aria-label={t.open} data-imagined="">
      <div role="status">
        <p><b>{t.imagined(change)}</b> {t.unchanged}</p>
        <p>{t.later}</p>
      </div>
      <div className={bar.actions}><button type="button" ref={back} onClick={onBack}>{t.back}</button></div>
    </section>
  );
}
