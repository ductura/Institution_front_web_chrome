"use client";

// WEB-PREDAJA-SAZETO (Daniel 12. 12.): "Kako je rad nastao", the sessions on one track in the replay's
// colours (n09), darker in the light theme. Each session is a button: hover, focus or tap writes its time and length in the caption under
// the track, so nothing is said only on hover. The track draws only what the summary carries (track-model).
// The full replay is its own page; one link leads there.
import { RowAction } from "@ductura/ui";
import { useState, type CSSProperties } from "react";

import { durationText, pasteWhen, spanText } from "./panel-model";
import styles from "./Track.module.css";
import { trackLayout, type TrackInput } from "./track-model";
import { useSummaryWords } from "./words";

/** The replay's session colours (n09 LANE_HUES), so the two pictures of the same work agree. */
export const LANE_HUES = ["#6f9f86", "#8b7fd0", "#4a9db0", "#b07a9c"] as const;
/** The same hues for the light theme: 3 : 1 or more on the paper at the track's opacity (WCAG 1.4.11). */
const LANE_HUES_LIGHT = ["#4f7d67", "#7163bd", "#34798a", "#96597f"] as const;

export default function Track({ input, replayHref }: { readonly input: TrackInput; readonly replayHref?: string }) {
  const track = trackLayout(input);
  const text = useSummaryWords();
  const t = text.track;
  const [shown, setShown] = useState<number | null>(null);
  if (track.sessions.length === 0) return null;
  const words = (n: number) => {
    const s = track.sessions[n - 1]!;
    return t.session.replace("{n}", String(n)).replace("{span}", spanText(s, text.span)).replace("{duration}", durationText(s.minutes));
  };
  const legend = {
    session: t.legendSession,
    paste: t.legendPaste,
    gap: `${t.legendGap} (${text.observed})`,
    declared: `${t.legendGap} (${text.declared})`,
  };
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.title}>{t.title}</figcaption>
      <div className={styles.ground}>
        <ol className={styles.lane} aria-label={t.label}>
          {track.sessions.map((s) => (
            <li key={s.number} style={{ left: `${s.left}%`, width: `${s.width}%`, "--hue": LANE_HUES[(s.number - 1) % LANE_HUES.length], "--hue-light": LANE_HUES_LIGHT[(s.number - 1) % LANE_HUES_LIGHT.length] } as CSSProperties}>
              {/* The label says the session in words; the caption shows the same for the eye, so it is not read twice. */}
              <button type="button" className={styles.session} aria-label={words(s.number)} data-shown={shown === s.number || undefined}
                onMouseEnter={() => setShown(s.number)} onFocus={() => setShown(s.number)} onClick={() => setShown(s.number)} />
            </li>
          ))}
        </ol>
        {/* The marks share the sessions' frame (the lane's inset), so a percent means the same place on both. */}
        <div className={styles.marks} aria-hidden="true">
          {track.pastes.map((p, i) => <span key={`p${i}`} className={styles.paste} style={{ left: `${p.left}%` }} title={pasteWhen(p.at, text.when)} />)}
          {track.gaps.map((g, i) => <span key={`g${i}`} className={styles.gap} data-kind={g.kind} style={{ left: `${g.left}%` }} />)}
        </div>
      </div>
      <p className={styles.caption} aria-hidden="true">{shown === null ? t.hint : words(shown)}</p>
      <ul className={styles.legend}>
        {track.kinds.map((kind) => (
          <li key={kind} data-kind={kind}>{legend[kind]}</li>
        ))}
      </ul>
      <p className="meta">{t.folded}</p>
      {replayHref !== undefined && <div className={styles.replay}><RowAction href={replayHref}>{t.replay}</RowAction></div>}
    </figure>
  );
}
