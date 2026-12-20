"use client";

import { useEffect, useState } from "react";
import { Button, Card, PageFrame, PageState } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { browserTransport, createApi, signInHref } from "../../../../../../src/client/api.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read";
import { useLocale } from "../../../i18n";
import { DEFAULT_STAMP } from "../../settings/region/region";
import { useHost } from "../../context";
import type { ExerciseRubricDefaults } from "../../exercise-rubric/publication";
import { readPublishedAssessment } from "../rubric/assessment";
import type { RevisionCall } from "../submission/revision/contract";
import { readStudentHistory, type HistoryCall } from "../submission/history/contract";
import { readReturns } from "./contract";
import { feedbackHistoryText as t } from "./messages.hr";
import { isEmpty, type FeedbackItem, type VersionFeedback } from "./model";
import { readFeedback, type FeedbackDeps, type FeedbackRead } from "./port";

export const feedbackPath = (assignmentId: string) => `/student/radni-prostor/${encodeURIComponent(assignmentId)}/povratno`;

export const browserFeedbackDeps = (defaults: ExerciseRubricDefaults): FeedbackDeps => ({
  history: (id) => readStudentHistory(createApi() as unknown as HistoryCall, id),
  returns: (id) => readReturns(createApi() as unknown as RevisionCall, id),
  document: async (id) => {
    const read = await readSubmittedWork(id, { baseUrl: window.location.origin, fetchImpl: browserTransport });
    if (read.kind === "session-expired") return { kind: "signedOut" };
    if (read.kind === "nepoznato") return { kind: "unavailable" };
    return { kind: "ready", documentId: "receipt" in read ? read.receipt.payload.documentId : null };
  },
  published: (documentId) => readPublishedAssessment(createApi(), documentId, defaults),
});

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
const day = (iso: string) => DEFAULT_STAMP.date(iso);

/**
 * "Povratne informacije" (STE-NOV-3): everything the teacher wrote about one work, per version the student submitted.
 * Logic and plain layout from @ductura/ui only; the design comes from Design Studio.
 */
export default function FeedbackHistoryPage({ assignmentId, deps }: { assignmentId: string; deps?: FeedbackDeps }) {
  const { base } = useHost();
  const { exerciseRubricDefaults } = useLocale().app;
  const [own] = useState(() => deps ?? browserFeedbackDeps(exerciseRubricDefaults));
  const [read, setRead] = useState<FeedbackRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readFeedback(own, assignmentId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [own, assignmentId, attempt]);

  let body;
  if (read === null) body = <PageState kind="loading" label={t.loading} />;
  else if (read.kind === "signedOut") {
    body = <p role="status">{t.signedOut} <a className="btn" href={signInHref(appHref(base, feedbackPath(assignmentId)))}>{t.signIn}</a></p>;
  } else if (read.kind === "unavailable") body = <><p role="alert">{t.unavailable}</p><Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></>;
  else if (isEmpty(read.history)) body = <p>{t.empty}</p>;
  else body = (
    <>
      {read.history.versions.map((v) => <Version key={v.n} version={v} />)}
      {read.history.beforeFirst.length > 0 ? (
        <Card title={t.beforeFirst}><Items items={read.history.beforeFirst} /></Card>
      ) : null}
    </>
  );

  return (
    <PageFrame title={t.title} lede={t.intro} back={{ href: appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}`), label: t.back }}>
      {body}
    </PageFrame>
  );
}

function Version({ version: v }: { version: VersionFeedback }) {
  return (
    <Card title={fill(t.version, { n: v.n, date: day(v.submittedAt) })}>
      <div data-feedback-version={v.n}>
        {v.afterDeadline ? <p>{t.afterDeadline}</p> : null}
        {v.withdrawnAt !== null ? <p>{fill(t.withdrawn, { date: day(v.withdrawnAt) })}</p> : null}
        {v.feedback.length === 0 ? <p>{t.noFeedback}</p> : <Items items={v.feedback} />}
      </div>
    </Card>
  );
}

function Items({ items }: { items: readonly FeedbackItem[] }) {
  return (
    <ol>
      {items.map((item) => (
        <li key={`${item.kind}-${item.at}`} data-feedback-item={item.kind}>
          {item.kind === "return" ? (
            <>
              <h3>{fill(t.returned, { date: day(item.at) })}</h3>
              <p>{item.comment}</p>
              <p>{item.dueAt === null ? t.noDue : fill(t.due, { date: day(item.dueAt) })}</p>
            </>
          ) : (
            <>
              <h3>{fill(t.assessment, { date: day(item.at) })}</h3>
              <p>{item.feedback ?? t.noComment}</p>
              {item.corrected ? <p>{t.corrected}</p> : null}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
