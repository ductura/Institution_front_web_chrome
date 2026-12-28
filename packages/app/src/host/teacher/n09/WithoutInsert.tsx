"use client";

// "Rad bez jednog umetka" (R-43): in the window of a paragraph the reader chooses an insertion, and the replay's own sheet
// is drawn without it, above a line that says the picture is imagined.
import { useEffect, useMemo, useRef, useState } from "react";

import type { DocumentNodeV3 } from "@/domain/document";
import { shorten } from "./display";
import bar from "./Hunt.module.css";
import styles from "./SentenceTrail.module.css";
import type { ReportedEvent } from "./narrowing";
import type { TextLineage } from "./text-lineage";
import { insertsIn } from "./without";
import { withoutMessages as t } from "./without.messages.hr";

/** Nothing at all when no insertion in the paragraph is long enough to be left out. */
export function WithoutChoice({ lineage, nodes, id, reports, onPick }: {
  nodes?: readonly DocumentNodeV3[]; lineage: TextLineage; id: string; reports: readonly ReportedEvent[]; onPick: (change: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const inserts = useMemo(() => insertsIn(lineage, id, nodes, reports), [lineage, id, nodes, reports]);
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

/** R-43: the line that stands under the sheet for as long as the imagined picture is on it. */
export function WithoutBar({ change, hasText, onBack }: { change: number; hasText: boolean; onBack: () => void }) {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus();
    back.current?.closest("[data-rp-window]")?.querySelector("[data-omission]")?.scrollIntoView?.({ block: "center" });
  }, []);
  return (
    <section className={bar.hunt} aria-label={t.open} data-imagined="">
      <div role="status">
        <p><b>{t.imagined(change)}</b> {t.unchanged}</p>
        <p>{hasText ? t.later : t.empty}</p>
      </div>
      <div className={bar.actions}><button type="button" ref={back} onClick={onBack}>{t.back}</button></div>
    </section>
  );
}
