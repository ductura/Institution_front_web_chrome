"use client";

import { LoadAlert } from "../../../states/States";
import Rounds from "../../../shared/rounds/Rounds";
import { LateLines, LateNotice } from "../../../shared/late-submissions/LateLines";
import { readLate, useLate } from "../../../shared/late-submissions/late";
import type { ApiCall } from "../../../shared/api-call";
import { readContents, useContents } from "../../../shared/submission-contents/contents";
import { ContentsNotice, SubmissionContents } from "../../../shared/submission-contents/SubmissionContents";
import { createApi } from "../../../../../../../src/client/api";
import { readReflections, reflectionOf, useReflections, useThreads, type Reflection, type ThreadsReader } from "../../../shared/submission-reflections/reflections";
import { ReflectionNotice, SubmissionReflection } from "../../../shared/submission-reflections/SubmissionReflection";
import { reflectionWords } from "../../../shared/submission-reflections/words";

// NF-3 PR-15 (E-11c, G-23): "Moje predaje", read only. Each submission with its attempt and time,
// the latest one with a link to the receipt step, a withdrawn one with its signed confirmation of withdrawal.
import { Button, LinkArrow } from "@ductura/ui";
import { useState } from "react";

import { downloadBlob } from "../../../../../../../src/components/editor/EarlierDraft";
import ReceiptSection from "./ReceiptSection";
import StepLink from "../steps/StepLink";
import type { SignedWithdrawalReceipt, WithdrawalReceipt } from "../withdraw/contract";
import { receiptFile } from "../withdraw/model";
import HistoryCopies from "./HistoryCopies";
import ReflectionForm, { type ReflectionCall } from "./ReflectionForm";
import type { HistoryRead, HistoryCall } from "./contract";
import { historyRows } from "./model";
import { atOf } from "../steps/time";
import { useAfterWords } from "./words";
import styles from "./history.module.css";

/** The signed withdrawal from the history, saved as the withdrawal section saves it; no request is made. */
function save(receipt: SignedWithdrawalReceipt): void {
  const { withdrawalId, assignmentId, withdrawnAt } = receipt.payload;
  const summary: WithdrawalReceipt = { withdrawalId, assignmentId, revision: null, withdrawnAt, signature: receipt.signature.signatureBase64Url, envelope: receipt };
  const file = receiptFile(summary);
  downloadBlob(new Blob([file.content], { type: file.type }), file.filename);
}

export type LateCall = ApiCall<"student.late-submissions.get">;
const defaultLate = (): LateCall => createApi();
type ContentsCall = ApiCall<"student.submission-contents.get">;
type ReflectionsCall = ApiCall<"student.submission-reflections.get"> & ReflectionCall;

export default function MySubmissions({ assignmentId, historyCall, lateCall = defaultLate, contentsCall = createApi, reflectionsCall = createApi, threadsOf, read, receiptHref, onRetry }: { assignmentId: string; historyCall: () => HistoryCall; lateCall?: (() => LateCall) | undefined; contentsCall?: () => ContentsCall; reflectionsCall?: () => ReflectionsCall; threadsOf?: ThreadsReader; read: HistoryRead | null; receiptHref: string; onRetry: () => void }) {
  // 5-M21: only a history with a submission after the deadline asks how late it was and under which rule.
  const late = useLate(assignmentId, read?.kind === "ready" && read.history.events.some((e) => e.kind === "submission" && e.afterDeadline), () =>
    readLate("student.late-submissions.get", () =>
      lateCall()("student.late-submissions.get", { params: { assignmentId }, query: undefined, body: undefined })));
  const words = useAfterWords();
  const history = read?.kind === "ready" && read.history.events.length > 0 ? read.history : null;
  const contents = useContents(history, () =>
    readContents("student.submission-contents.get", () =>
      contentsCall()("student.submission-contents.get", { params: { assignmentId }, query: undefined, body: undefined })));
  const reflections = useReflections(history, () =>
    readReflections("student.submission-reflections.get", () =>
      reflectionsCall()("student.submission-reflections.get", { params: { assignmentId }, query: undefined, body: undefined })));
  const [sent, setSent] = useState<{ id: string; reflection: Reflection } | null>(null);
  const [writing, setWriting] = useState(false);
  const [round, setRound] = useState(0);
  const linked = reflections.read?.kind === "ready" && reflections.read.reflections.some((one) => one.threadIds.length > 0);
  const documentId = history?.events.flatMap((e) => e.kind === "submission" && e.documentId !== undefined ? [e.documentId] : []).at(-1);
  const threads = useThreads(documentId, linked || writing, round, threadsOf);
  if (words === null) return null;
  const t = words.history;
  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "session-expired") return null;
  if (read.kind === "nepoznato") {
    return (
      <ReceiptSection title={t.title}>
        <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry }} />
      </ReceiptSection>
    );
  }
  const rows = historyRows(read.history.events, words);
  if (rows.length === 0) return <p>{t.empty}</p>;
  return (
    <ReceiptSection title={t.title}>
      <div className={styles.rounds}><Rounds events={read.history.events} /></div>
      <HistoryCopies key={assignmentId} assignmentId={assignmentId} history={read.history} historyCall={historyCall} />
      <LateNotice late={late} />
      <ContentsNotice state={contents} locale={words.locale} />
      <ReflectionNotice state={reflections} locale={words.locale} />
      <ul className={styles.timeline} data-testid="my-submissions" role="list">
        {rows.map((row) => {
          const reflection = reflectionOf(reflections.read, row.attempt, row.revision) ?? (sent?.id === row.key ? sent.reflection : undefined);
          return <li key={row.key} aria-current={row.state.kind === "current" ? "true" : undefined}>
            <div className={styles.heading}>
              <p>{row.line}</p>
              <span>{t.version.replace("{n}", String(row.revision))}</span>
            </div>
            <LateLines late={late} submissionId={row.submissionId} when={atOf} />
            {row.team !== undefined && <p className={styles.team}>{row.team}</p>}
            {row.state.kind === "current" && (
              <>
                <p>{t.current}</p>
                <StepLink href={receiptHref}>{t.openReceipt}<LinkArrow /></StepLink>
              </>
            )}
            {row.state.kind === "earlier" && <p>{t.earlier}</p>}
            {row.state.kind === "withdrawn" && (
              <>
                <p>{row.state.line}</p>
                {row.state.receipt !== null && (() => {
                  const receipt = row.state.receipt;
                  return (
                    <Button tone="quiet" aria-label={t.downloadWithdrawalFor.replace("{n}", String(row.attempt))} onClick={() => save(receipt)}>
                      {t.downloadWithdrawal}
                    </Button>
                  );
                })()}
              </>
            )}
            <SubmissionContents read={contents.read} attempt={row.attempt} revision={row.revision} locale={words.locale} />
            {sent?.id === row.key && <p role="status">{reflectionWords[words.locale].sent}</p>}
            <SubmissionReflection reflection={reflection} threads={threads} locale={words.locale} />
            {row.state.kind === "current" && reflections.read?.kind === "ready" && (
              <ReflectionForm key={row.key} assignmentId={assignmentId} submission={{ submissionId: read.history.events.find((e) => e.id === row.key)?.submissionId ?? row.key, attempt: row.attempt, revision: row.revision }}
                threads={threads} locale={words.locale} call={reflectionsCall} taken={reflection !== undefined} onOpen={() => setWriting(true)}
                onSent={(made) => setSent({ id: row.key, reflection: made })} onExists={reflections.reload} onThreadsChanged={() => setRound((n) => n + 1)} />
            )}
          </li>;
        })}
      </ul>
    </ReceiptSection>
  );
}
