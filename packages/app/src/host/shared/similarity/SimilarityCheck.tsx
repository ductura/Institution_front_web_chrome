"use client";

// PODUDARNOST: the state of the check of one work, for the student and for the teacher (the same report, D-260). While
// a check runs the page asks again by itself; a hidden tab asks nothing.
import { PageState } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import type { SimilarityRead, SimilarityStart } from "../../../../../../src/client/work-similarity";
import { visiblePoll } from "../visible-poll";
import { similarityMessages as t } from "./messages.hr";
import type { SimilarityPort } from "./port";
import SimilarityReport, { type SourceActions } from "./SimilarityReport";
import { AssignmentNote } from "./SettingsPanel";
import { fromAssignment } from "./settings";
import styles from "./similarity.module.css";

const POLL = { baseMs: 3_000, maxMs: 15_000 } as const;

const running = (read: SimilarityRead | null) => read?.kind === "ready"
  && (read.value.state === "running" || (read.value.state === "done" && (read.value.report.internet?.running === true || read.value.report.references?.foreign === "running")));

export default function SimilarityCheck({ port, documentId, role, onSignedOut }: {
  port: SimilarityPort; documentId: string; role: "student" | "teacher"; onSignedOut?: () => void;
}) {
  const [read, setRead] = useState<SimilarityRead | null>(null);
  const [asked, setAsked] = useState(false);
  const [problem, setProblem] = useState<SimilarityStart | null>(null);
  const live = useRef(true);
  const load = useCallback(async () => {
    const next = await port.read(documentId).catch((): SimilarityRead => ({ kind: "unavailable" }));
    if (live.current) setRead(next);
    return next;
  }, [port, documentId]);
  useEffect(() => {
    live.current = true;
    setRead(null);
    void load();
    return () => { live.current = false; };
  }, [load]);

  const state = read?.kind === "ready" ? read.value : null;
  // A first result is shown while the internet is still searched; the page keeps asking until the last one.
  const runs = running(read);
  useEffect(() => {
    if (!runs) return;
    const poll = visiblePoll({ ...POLL, read: async () => {
      const next = await port.read(documentId);
      // One missed answer keeps the page waiting; it asks again.
      if (next.kind === "unavailable") return false;
      if (live.current) setRead(next);
      return !running(next);
    } });
    return () => poll.stop();
  }, [runs, port, documentId]);
  useEffect(() => { if (read?.kind === "signedOut") onSignedOut?.(); }, [read, onSignedOut]);

  const start = async () => {
    setAsked(true);
    setProblem(null);
    const answer = await port.start(documentId).catch((): SimilarityStart => "unavailable");
    if (!live.current) return;
    if (answer === "started") await load(); else if (answer === "signedOut" || answer === "notFound") setRead({ kind: answer }); else setProblem(answer);
    if (live.current) setAsked(false);
  };

  // The server decides who may write (C-23); the student is not offered it. The new record is read before the answer is said.
  const written = async (sent: ReturnType<SimilarityPort["exclude"]>) => {
    const outcome = await sent;
    if (outcome === "signedOut") setRead({ kind: "signedOut" }); else if (outcome === "ok" || outcome === "conflict") await load();
    return outcome;
  };
  const actions: SourceActions | null = role === "student" ? null : {
    exclude: (sourceId, reason, text) => written(port.exclude(documentId, sourceId, reason, text)),
    restore: (exclusionId, text) => written(port.restore(documentId, exclusionId, text)),
  };

  if (read === null || read.kind === "signedOut") return <PageState kind="loading" label={t.loading} />;
  // The student's page has already found the work as their own: what is missing is a saved text.
  if (read.kind === "notFound") return <PageState kind="empty" text={role === "student" ? t.nothingSaved : t.notFound} />;
  if (read.kind === "unavailable") return <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => { setRead(null); void load(); }} />;
  if (state === null || state.state === "off") return <PageState kind="empty" text={t.off} />;
  if (state.state === "not_submitted") return <PageState kind="empty" text={t.notSubmitted} />;

  const failure = problem !== null && <p role="alert" className={styles.problem}>{problem === "wait" ? t.wait : t.startFailed}</p>;
  const button = (label: string, main: boolean) => <button type="button" className={main ? styles.main : styles.act} disabled={asked} onClick={() => void start()}>{asked ? t.starting : label}</button>;
  const own = role === "student" && !state.submitted && <p className={styles.note} data-only-you="">{t.onlyYou}</p>;
  if (state.state === "done") return <>{own}<SimilarityReport report={state.report} exclusions={state.exclusions} share={state.share} settings={state.settings} documentId={documentId} actions={actions} />{failure}</>;
  return <div className={styles.waiting} data-similarity-state={state.state}>
    {state.state === "running" ? <p role="status" className={styles.running}>{t.running}</p> : <>
      <p role="status">{state.state === "unreadable" ? t.unreadable[state.reason] : t[state.state]}</p>
      {state.state === "none" && <p className={styles.quiet}>{t.noneHint}</p>}
      {state.state !== "unreadable" && button(state.state === "none" ? t.start : t.startAgain, true)}
    </>}
    <AssignmentNote settings={fromAssignment(state.settings)} />
    {own}{failure}
  </div>;
}
