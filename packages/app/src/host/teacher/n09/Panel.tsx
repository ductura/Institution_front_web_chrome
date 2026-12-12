"use client";

// The right panel of the replay, "Tijek pisanja" (REP-1): for now the card of the mark the replay stands on and the record's
// gap at this place; the cards of the prototype come in later steps.
import type { ReactNode, Ref } from "react";

import replayStyles from "@/components/replay/ReplayView.module.css";
import { gapWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import type { MarkFacts } from "./summary";
import styles from "./Replay.module.css";
import panel from "./Panel.module.css";

const t = messagesHr.replay;
type Gap = { gap: Parameters<typeof gapWords>[0]; beforeIndex: number };

export function Panel({ facts, here, canContinue, onContinue, goRef, children }: {
  facts: MarkFacts | null; here: readonly Gap[];
  /** "Nastavi" only plays on; on the last step there is nothing to play, so it is not shown. */
  canContinue: boolean; onContinue: () => void; goRef: Ref<HTMLButtonElement>;
  children?: ReactNode;
}) {
  return (
    <aside className={panel.panel} aria-label={m.sideLabel}>
      <h2 className={panel.title}>{m.panelTitle}</h2>
      {facts !== null && (
        <section className={`${styles.event} ${facts.kind === "delete" ? styles.eventDelete : ""}`} aria-labelledby="rp-event">
          <h3 id="rp-event" className={styles.eventKind}>{facts.kind === "delete" ? m.eventDelete : facts.kind === "drop" ? m.eventDrop : m.eventPaste}</h3>
          <p className={styles.eventFact}>{m.eventChars(m.chars(facts.chars))}</p>
          {facts.kind !== "delete" && <p className={styles.eventNote}>{`${m.eventCited(facts.cited, facts.paragraphs > 1)} ${m.eventLater(facts.later, facts.paragraphs > 1)}`}</p>}
          {canContinue && <button ref={goRef} type="button" className="btn" onClick={onContinue}>{m.eventGo}</button>}
        </section>
      )}
      {/* A gap of the record is said in the window, where the replay is watched: a gap is shown as a gap (PRODUCT §5). */}
      {here.length > 0 && (
        <div className={styles.barGaps}>
          {here.map((g) => {
            const words = gapWords(g.gap, g.beforeIndex);
            return <div key={`${g.gap}-${g.beforeIndex}`} className={replayStyles.gap} role="note"><strong>{t.gapTitle}</strong><span>{words.text}</span>{words.note !== null && <span>{words.note}</span>}</div>;
          })}
        </div>
      )}
      {children}
    </aside>
  );
}
