"use client";

// ARH-S8c: anonymous grading of one assignment, as calm rows above its submissions. The rows show what the
// server holds: they change only after its answer. After every write that was, or may have been, recorded
// `onChanged` lets the page read its lists again, because the ids of the works change with the state.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@ductura/ui";

import { anonymousGradingMessages as t } from "./messages.hr";
import { anonymousGradingPort, type GradingCall, type GradingRead } from "./port";
import styles from "./GradingSwitch.module.css";

type Step = "enable" | "disable" | "reveal";
type Note = { readonly tone: "status" | "alert"; readonly text: string };
type Props = {
  readonly call: GradingCall;
  readonly assignmentId: string;
  /** A work of the assignment is submitted, so the names can no longer be hidden; null until the list is read. */
  readonly submitted: boolean | null;
  readonly onChanged: () => void;
  readonly onSignedOut: () => void;
};

export default function GradingSwitch(props: Props) {
  // Another assignment starts from nothing: no state, no open step and no answer is carried over.
  return <Rows key={props.assignmentId} {...props} />;
}

function Rows({ call, assignmentId, submitted, onChanged, onSignedOut }: Props) {
  const port = useMemo(() => anonymousGradingPort(() => call), [call]);
  const [read, setRead] = useState<GradingRead | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const live = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    live.current = true;
    void port.read(assignmentId).then((next) => {
      if (!live.current) return;
      if (next.kind === "signedOut") onSignedOut();
      setRead(next);
    });
    return () => { live.current = false; };
  }, [port, assignmentId, onSignedOut]);

  useEffect(() => { if (step !== null) cancel.current?.focus(); }, [step]);

  function close() {
    setStep(null);
    // The buttons of the step are gone; focus stays in the section.
    heading.current?.focus();
  }

  async function run(asked: Step) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    const outcome = asked === "reveal" ? await port.reveal(assignmentId) : await port.set(assignmentId, asked === "enable");
    if (!live.current) return;
    if (outcome.kind === "signedOut") { setBusy(false); onSignedOut(); return; }
    const next = await port.read(assignmentId);
    if (!live.current) return;
    setRead(next);
    setBusy(false);
    close();
    // Another tab or colleague changed it first: the rows now show that state, so there is nothing to warn about.
    const changedElsewhere = outcome.kind === "conflict" && read?.kind === "ready" && next.kind === "ready" && next.state !== read.state;
    if (outcome.kind === "done") setNote({ tone: "status", text: t.done[asked] });
    else if (!changedElsewhere) setNote({ tone: "alert", text: outcome.kind === "conflict" ? t.conflict[asked] : outcome.kind === "notFound" ? t.notHolder : t.unknown });
    // Turning on is refused after the first submission, which this page's list does not hold yet.
    const outdated = asked === "enable" && outcome.kind === "conflict";
    if (outcome.kind === "done" || outcome.kind === "unknown" || outdated || changedElsewhere) onChanged();
  }

  if (read === null || read.kind === "signedOut" || read.kind === "notFound") return null;

  const offered: readonly Step[] = read.kind !== "ready" ? []
    : read.state === "off" ? (submitted === false ? ["enable"] : [])
    : read.state === "hidden" ? (read.ungradedCount === 0 ? ["reveal", "disable"] : ["disable"])
    : [];

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.text}>
        <h2 id={titleId} ref={heading} tabIndex={-1}>{t.title}</h2>
        {read.kind === "unavailable" ? <p>{t.unavailable}</p> : <p>{t.state[read.state]}</p>}
        {read.kind === "ready" && read.state === "off" && submitted === true && <p className={styles.quiet}>{t.tooLate}</p>}
        {read.kind === "ready" && read.state === "hidden" && step === null && (
          <p className={styles.quiet}>{[t.untilReveal, t.freeText, ...(read.ungradedCount > 0 ? [t.waiting(read.ungradedCount)] : [])].join(" ")}</p>
        )}
      </div>
      {step === null ? (
        offered.length > 0 && (
          <div className={styles.actions}>
            {offered.map((name) => (
              <Button key={name} tone="secondary" onClick={() => { setNote(null); setStep(name); }}>{t.actions[name]}</Button>
            ))}
          </div>
        )
      ) : (
        <>
          <div className={styles.confirm}>
            {step === "enable" && read.kind === "ready" && read.worksStarted && <p>{t.worksStarted}</p>}
            {t.confirm[step].map((line) => <p key={line}>{line}</p>)}
            {step === "enable" && <><p>{t.untilReveal}</p><p>{t.freeText}</p></>}
          </div>
          <div className={styles.actions}>
            <Button tone="secondary" busy={busy} onClick={() => void run(step)}>{t.actions[step]}</Button>
            <Button ref={cancel} tone="ghost" disabled={busy} onClick={close}>{t.actions.cancel}</Button>
          </div>
        </>
      )}
      <p role="status" className={styles.live}>{busy ? t.saving : note?.tone === "status" ? note.text : ""}</p>
      {note?.tone === "alert" && <p role="alert" className={styles.live}>{note.text}</p>}
    </section>
  );
}
