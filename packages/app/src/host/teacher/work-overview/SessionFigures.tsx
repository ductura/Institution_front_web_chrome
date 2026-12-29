"use client";

// The figures of one session, the same below the chart and in the window of a period.
import type { RefObject } from "react";

import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { workFrameMessages as text } from "../n06/messages.hr";
import { pauseText, rhythmOf, sessionShare, type SessionRow } from "../n06/timeline-model";
import type { useTimeline } from "../n06/useTimeline";
import { rhythmMessages as rhythmText } from "../review/rhythm/messages.hr";
import { KindIcon } from "../n09/KindIcon";
import { at, characters, duration } from "../n10/model";
import { sessionLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import { overviewMessages as m } from "./messages.hr";
import styles from "./overview.module.css";

export default function SessionFigures({ rows, open, first, bursts, replayHref, replayOrigin, line }: {
  rows: readonly SessionRow[]; open: SessionRow; first: number | null; bursts: ReturnType<typeof useTimeline>["bursts"];
  replayHref: string | null; replayOrigin: ReplayOrigin; line?: RefObject<HTMLHeadingElement | null>;
}) {
  const part = sessionShare(rows, open.index);
  const rhythm = bursts === null ? null : rhythmOf(rows, bursts)[open.index] ?? null;
  const speed = bursts === null ? null : open.inserted ? text.speedInserted : open.restored ? null : open.perMinute === null ? null : text.perMinute(open.perMinute);
  return (
    <div className={styles.session}>
      <div className={styles.sessionLine}>
        <h3 id="odabrana-sesija" ref={line} tabIndex={-1}>{text.sessionOf(open.index + 1, rows.length)}</h3>
        <span>{open.day}, {open.time.replace(" – ", " do ")}</span>
        <span>{duration(open.minutes)}</span>
        {open.words !== null && <span>{m.words(open.words)}</span>}
      </div>
      {/* Offered only when the record says where the session is, so it never opens another one. */}
      {replayHref !== null && first !== null && <a className="btn secondary" href={sessionLink(replayHref, replayOrigin, open.from, first)}><KindIcon name="play" size={14} />{m.replayOne}</a>}
      {/* Its own element for each session, so another session starts closed. */}
      <details key={open.index} className={styles.more}>
        <summary>{m.more}</summary>
        <ul className={styles.sessionLine}>
          {part !== null && <li>{part.percent} % {part.unit === "words" ? text.sShareWords : text.sShareMinutes}</li>}
          {bursts !== null && <li>{text.sSpeed}: {speed ?? text.speedNone}</li>}
          {bursts !== null && <li>{text.sPause}: {open.pauseBefore === null ? text.sFirst : pauseText(open.pauseBefore)}</li>}
          {rhythm !== null && rhythm.bursts > 0 && <li>{text.sRhythm}: {text.rhythmLine(countHr(rhythm.bursts, "niz", "niza", "nizova"), rhythm.medianGapMs)}</li>}
          {open.pastes.map((p, i) => <li key={i}>{m.events.paste}: {at(p.at.from)}, {characters(p.characters)}</li>)}
          {open.restored && <li>{bursts === null || open.inserted ? text.sRestored : text.sRestoredSpeed}</li>}
        </ul>
        {part !== null && <p className={styles.quiet}>{meaning.share}</p>}
        {bursts !== null && <p className={styles.quiet}>{speed !== null && !open.inserted && `${text.speedSessionBasis} `}{open.pauseBefore !== null && `${text.pauseBasis} `}{rhythm !== null && rhythm.bursts > 0 && `${text.rhythmBasis} `}{rhythmText.usual}</p>}
      </details>
    </div>
  );
}
