import { DucturaMark } from "../side-shell";
import styles from "./EntryScreen.module.css";

/** "puni": the app's code is still arriving; "spremno": React has loaded; "zaustavljeno": the operator stopped the app. */
export type EntryPhase = "puni" | "spremno" | "zaustavljeno";

export type EntryScreenProps = {
  phase: EntryPhase;
  /** The name of the loading status (e.g. "Učitavanje Ducture"). */
  loadingLabel: string;
  /** Shown only when the loading takes far longer than usual. */
  slowNote: string;
  stoppedTitle: string;
  stoppedBody: string;
  reasonLabel: string;
  /** The operator's reason for the stop. */
  reason?: string | undefined;
};

/** The outline of the Ductura mark in one colour: the empty D the fill rises in. */
function MarkOutline({ className }: { className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="40">
        <path d="M38 22 V98" />
        <path d="M38 22 C104 22 104 98 38 98" />
      </g>
    </svg>
  );
}

/**
 * DIZ-ULAZ-D: the first thing a user sees of the app. The D of the Ductura mark fills from 0 to 90 % while the
 * app's code arrives (a CSS animation, so it runs before any script) and reaches 100 % only when the caller says
 * React has loaded. The same screen says when the operator stopped the app, with the reason.
 */
export function EntryScreen({ phase, loadingLabel, slowNote, stoppedTitle, stoppedBody, reasonLabel, reason }: EntryScreenProps) {
  const stopped = phase === "zaustavljeno";
  const filling = phase === "puni";
  // Ready, the screen only fades over the page, so it leaves the accessibility tree at once and the page's own
  // status is the only one.
  return (
    <div className={styles.ulaz} data-ulaz={phase} role={filling ? "status" : undefined} aria-label={filling ? loadingLabel : undefined}
      aria-hidden={phase === "spremno" ? true : undefined}>
      <div className={styles.znak}>
        <MarkOutline className={styles.prazno} />
        <DucturaMark className={styles.puno} />
      </div>
      {stopped ? (
        <div className={styles.poruka}>
          <h1>{stoppedTitle}</h1>
          <p>{stoppedBody}</p>
          {reason ? (
            <p>
              <strong>{reasonLabel}</strong> {reason}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <p className={styles.posto} aria-hidden="true" />
          <p className={styles.sporo}>{slowNote}</p>
        </>
      )}
    </div>
  );
}
