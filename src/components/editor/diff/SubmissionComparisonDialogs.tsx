"use client";

import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { OglIcon, OglScope, oglStyles } from "../ogl-dialog/parts";
import { VersionComparison, type VersionComparisonProps } from "./VersionComparison";
import { comparisonHr as t } from "./messages.hr";
import styles from "./SubmissionComparisonDialogs.module.css";

/** ED-CIJELI D34 (mentor3.js:111-129 m3in): the counts the caller reads; `null` = the page cannot give them yet. */
export type RoundSummary = {
  comments: { done: number; open: number; answered: number; student: number } | null;
  flags: readonly { count: number; text: string }[] | null;
  origin: { unknownPct: number; aiPct: number } | null;
};

type Props = VersionComparisonProps & {
  mode: "submissions" | "round" | null;
  onClose: () => void;
  onCompare: () => void;
  /** Supplied by the mentor host when it has a round to review. */
  round?: {
    number: number; openComments?: () => void; openReview?: () => void; openOrigin?: () => void;
    /** Absent = the three sections say "nedostupno" (never guessed). */
    summary?: RoundSummary;
    /** "Vrati na doradu", only while the round awaits review. */
    sendBack?: () => void;
  };
};

const Count = ({ n, text }: { n: number; text: string }) => <p><strong>{n}</strong> {text}</p>;

function RoundSection({ title, read, children, action }: { title: string; read: unknown; children: ReactNode; action?: ReactNode }) {
  return <section aria-label={title}>
    <h3>{title}</h3>
    {read === null || read === undefined ? <p role="status">{t.roundUnavailable}</p> : children}
    {action}
  </section>;
}

// Keep the sheet independent of the teacher drawer's width, colour and inert state.
function ComparisonSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  const previous = useRef(title);
  useEffect(() => {
    if (previous.current === title) return;
    previous.current = title;
    const container = body.current?.parentElement;
    if (container) {
      container.scrollTop = 0;
      container.closest("dialog")?.querySelector<HTMLButtonElement>("header button")?.focus({ preventScroll: true });
    }
  }, [title]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div data-editor-look="" className={styles.scope}>
      <Dialog open sheet wide title={title} onClose={onClose} closeLabel={t.close}>
        <OglScope />
        <div ref={body} className={styles.sheet}>{children}</div>
      </Dialog>
    </div>, document.body);
}

export function SubmissionComparisonDialogs({ mode, onClose, onCompare, round, ...props }: Props) {
  const isRound = mode === "round" && round !== undefined;
  if (mode === null || (mode === "round" && !round)) return null;
  const title = isRound ? t.roundNumber(round.number) : t.submissions;
  return <ComparisonSheet title={title} onClose={onClose}>
    {isRound && <h3>{t.whatsNew}</h3>}
    <VersionComparison {...props} mode={isRound ? "round" : "submissions"} />
    {isRound && <>
      <RoundSection title={t.roundComments} read={round.summary?.comments}
        action={round.openComments && <button type="button" className={oglStyles.quiet} onClick={() => { onClose(); round.openComments?.(); }}>{t.openComments}</button>}>
        {round.summary?.comments && <>
          <Count n={round.summary.comments.done} text={t.cDone} />
          <Count n={round.summary.comments.open} text={t.cOpen} />
          <Count n={round.summary.comments.answered} text={t.cAnswered} />
          {round.summary.comments.student > 0 && <Count n={round.summary.comments.student} text={t.cStudent} />}
        </>}
      </RoundSection>
      <RoundSection title={t.roundFlags} read={round.summary?.flags}
        action={round.openReview && <button type="button" className={oglStyles.quiet} onClick={() => { onClose(); round.openReview?.(); }}>{t.openReview}</button>}>
        {round.summary?.flags && (round.summary.flags.length === 0 ? <p>{t.noFlags}</p>
          : round.summary.flags.map((f) => <Count key={f.text} n={f.count} text={f.text} />))}
      </RoundSection>
      <RoundSection title={t.roundOrigin} read={round.summary?.origin}
        action={round.openOrigin && <button type="button" className={oglStyles.quiet} onClick={() => { onClose(); round.openOrigin?.(); }}>{t.openOrigin}</button>}>
        {round.summary?.origin && <>
          <p><strong>{round.summary.origin.unknownPct} %</strong> {t.oUnknown}</p>
          <p><strong>{round.summary.origin.aiPct} %</strong> {t.oAi}</p>
        </>}
      </RoundSection>
      <button type="button" className={oglStyles.soft} onClick={onCompare}><OglIcon name="Columns2" size={16} />{t.submissions}</button>
    </>}
    <div className={oglStyles.foot}>
      {isRound && round.sendBack && <button type="button" className={oglStyles.soft} onClick={() => { onClose(); round.sendBack?.(); }}>{t.sendBack}</button>}
      <button type="button" className={isRound ? oglStyles.primary : oglStyles.quiet} onClick={onClose}>{isRound ? t.roundOk : t.close}</button>
    </div>
  </ComparisonSheet>;
}

/** "Usporedi s …" (mode "with") in the same sample sheet as the round and submissions dialogs. */
export function CompareWithDialog({ title, onClose, ...props }: Omit<Props, "mode" | "onClose" | "onCompare" | "round"> & { title: string; onClose: () => void }) {
  return <ComparisonSheet title={title} onClose={onClose}>
    <VersionComparison {...props} mode="with" />
    <div className={oglStyles.foot}>
      <button type="button" className={oglStyles.quiet} onClick={onClose}>{t.close}</button>
    </div>
  </ComparisonSheet>;
}

export function SubmissionComparisonActions(props: Omit<Props, "mode" | "onClose" | "onCompare">) {
  const [mode, setMode] = useState<Props["mode"]>(null);
  return <>
    <Button tone="quiet" aria-haspopup="dialog" onClick={() => setMode("submissions")}>{t.submissions}</Button>
    {props.round && <Button tone="quiet" aria-haspopup="dialog" onClick={() => setMode("round")}>{t.round}</Button>}
    <SubmissionComparisonDialogs {...props} mode={mode} onClose={() => setMode(null)} onCompare={() => setMode("submissions")} />
  </>;
}
