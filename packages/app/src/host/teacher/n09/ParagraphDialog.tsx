"use client";

// "Prati promjene" (REP-5): opened by a click or Enter on a paragraph of the sheet, in the rows of the prototype's dialogs.
// Replays only that paragraph, lists its changes (a click jumps to one) and goes back to the whole work. Only what the record
// holds is shown: no time, no invented names. The words are whole (Daniel, 22 Dec 2026).
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { ReactNode } from "react";

import { FindMoment } from "./FindMoment";
import { SentenceTrail } from "./SentenceTrail";
import { displayMessages as d } from "./display.messages.hr";
import { kindClass, kindTitle, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { brief } from "./panel-model";
import { ReplayDialog } from "./ReplayDialog";

export type ParagraphChange = { index: number; kind: LookKind; removed: string; inserted: string; annotation?: string | null };

export function ParagraphDialog({ ordinal, trail, without, changes, isScoped, narrowed, onOnly, onWhole, onJump, onClose }: {
  /** The insertions that can be left out of the picture of the work (R-43). */
  without?: ReactNode;
  trail?: { history: readonly ParagraphHistoryEntry[]; at: number; text: string };
  ordinal: number | null; changes: readonly ParagraphChange[];
  /** This paragraph is the one already replayed alone, so only the way back is offered. */
  isScoped: boolean;
  /** Some paragraph is replayed alone (this one or another): "back to the whole work" is offered. */
  narrowed: boolean;
  onOnly: () => void; onWhole: () => void; onJump: (index: number) => void; onClose: () => void;
}) {
  return (
    <ReplayDialog id="rp-paragraph" title={d.paragraphTitle(ordinal)} onClose={onClose}>
      <ul className="popis">
        {!isScoped && (
          <li><button type="button" className="red" data-act="only" disabled={changes.length === 0} onClick={onOnly}>
            <span className="ik"><KindIcon name="tree" /></span><b>{d.paragraphOnly}</b><small>{d.paragraphOnlyNote}</small>
          </button></li>
        )}
        {narrowed && (
          <li><button type="button" className="red" data-act="whole" onClick={onWhole}>
            <span className="ik"><KindIcon name="work" /></span><b>{d.paragraphWhole}</b><small>{d.paragraphWholeNote}</small>
          </button></li>
        )}
      </ul>
      {trail && <SentenceTrail {...trail} onJump={onJump} />}
      {trail && <FindMoment history={trail.history} at={trail.at} onJump={onJump} />}
      {without}
      <h3 className="pod">{d.paragraphChanges}</h3>
      {changes.length === 0 ? <p className="nema">{d.paragraphNone}</p> : (
        <ul className="popis" data-changes="">
          {changes.map((c) => {
            const gone = c.inserted.trim() === "";
            return (
              <li key={c.index}>
                <button type="button" className="red" onClick={() => onJump(c.index)}>
                  <span className={`ik ${kindClass(c.kind)}`}><KindIcon name={c.kind} /></span>
                  <b className={kindClass(c.kind)}>{c.annotation ?? kindTitle(c.kind)}</b>{" "}<i>{c.index}</i>{" "}
                  <small className={gone ? "izvod van" : "izvod"}>{brief(gone ? c.removed : c.inserted, 64)}</small>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ReplayDialog>
  );
}