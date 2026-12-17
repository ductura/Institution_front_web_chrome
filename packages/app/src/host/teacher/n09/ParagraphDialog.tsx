"use client";

// "Prati promjene" (REP-5): opened by a click or Enter on a paragraph of the sheet. Replays only that paragraph, lists its
// changes (a click jumps to one) and goes back to the whole work. Only what the record holds is shown: no time, no invented names.
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { SentenceTrail } from "./SentenceTrail";
import { changeKindOf, shorten } from "./display";
import { displayMessages as d } from "./display.messages.hr";
import { DisplayDialog } from "./DisplayDialog";
import styles from "./Display.module.css";

export type ParagraphChange = { index: number; removed: string; inserted: string; pasted: boolean; annotation?: string | null };

export function ParagraphDialog({ ordinal, trail, changes, isScoped, narrowed, onOnly, onWhole, onJump, onClose }: {
  trail?: { history: readonly ParagraphHistoryEntry[]; at: number; text: string };
  ordinal: number | null; changes: readonly ParagraphChange[];
  /** This paragraph is the one already replayed alone, so only the way back is offered. */
  isScoped: boolean;
  /** Some paragraph is replayed alone (this one or another): "back to the whole work" is offered. */
  narrowed: boolean;
  onOnly: () => void; onWhole: () => void; onJump: (index: number) => void; onClose: () => void;
}) {
  return (
    <DisplayDialog id="rp-paragraph" title={d.paragraphTitle(ordinal)} onClose={onClose}>
      <div className={styles.choices}>
        {!isScoped && (
          <button type="button" className={styles.option} data-act="only" disabled={changes.length === 0} onClick={onOnly}>
            <b>{d.paragraphOnly}</b><span>{d.paragraphOnlyNote}</span>
          </button>
        )}
        {narrowed && (
          <button type="button" className={styles.option} data-act="whole" onClick={onWhole}>
            <b>{d.paragraphWhole}</b><span>{d.paragraphWholeNote}</span>
          </button>
        )}
      </div>
      {trail && <SentenceTrail {...trail} onJump={onJump} />}
      <h3 className={styles.groupTitle}>{d.paragraphChanges}</h3>
      {changes.length === 0 ? <p className={styles.note}>{d.paragraphNone}</p> : (
        <ul className={styles.changes}>
          {changes.map((c) => (
            <li key={c.index}>
              <button type="button" className={styles.option} onClick={() => onJump(c.index)}>
                <b>{d.paragraphChange(c.index)}</b>
                <span>{c.annotation ?? d.kind[changeKindOf(c.removed, c.inserted, c.pasted)]}{shorten(c.removed !== "" ? c.removed : c.inserted, 40) !== "" ? `: ${shorten(c.removed !== "" ? c.removed : c.inserted, 40)}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </DisplayDialog>
  );
}
