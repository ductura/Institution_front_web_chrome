"use client";

import { useEffect, useState } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import { browserTransport, createApi, signInHref } from "../../../../../../src/client/api.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read";
import { useLocale } from "../../../i18n";
import { DEFAULT_STAMP } from "../../settings/region/region";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { leafDate } from "../home/format";
import { homeText } from "../home/messages.hr";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import type { ExerciseRubricDefaults } from "../../exercise-rubric/publication";
import { readPublishedAssessment } from "../rubric/assessment";
import type { RevisionCall } from "../submission/revision/contract";
import { readStudentHistory, type HistoryCall } from "../submission/history/contract";
import { readReturns } from "./contract";
import { feedbackHistoryText as t } from "./messages.hr";
import { isEmpty, type FeedbackItem, type VersionFeedback } from "./model";
import { readFeedback, type FeedbackDeps, type FeedbackRead } from "./port";
import styles from "./History.module.css";

export const feedbackPath = (assignmentId: string) => `/student/radni-prostor/${encodeURIComponent(assignmentId)}/povratno`;

export const browserFeedbackDeps = (defaults: ExerciseRubricDefaults): FeedbackDeps => ({
  history: (id) => readStudentHistory(createApi(), id),
  returns: (id) => readReturns(createApi(), id),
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
 * The versions stand down the page, newest first, and the teacher's words of each on paper beside its date.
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
  if (read === null) body = <div className={look.state}><ListSkeleton label={t.loading} /></div>;
  else if (read.kind === "signedOut") {
    body = <p role="status" className={`${look.state} ${sheet.wrap}`}>{t.signedOut} <a className={look.btn} href={signInHref(appHref(base, feedbackPath(assignmentId)))}>{t.signIn}</a></p>;
  } else if (read.kind === "unavailable") body = <div className={look.state}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} /></div>;
  else if (isEmpty(read.history)) body = <p className={look.state}>{t.empty}</p>;
  else body = (
    <div className={styles.versions}>
      {read.history.versions.map((v) => <Version key={v.n} version={v} />)}
      {read.history.beforeFirst.length > 0 ? (
        <section className={styles.version}>
          <h2>{t.beforeFirst}</h2>
          <Items items={read.history.beforeFirst} />
        </section>
      ) : null}
    </div>
  );

  return (
    <LookPage title={t.title} sub={t.intro} back={{ href: appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}`), label: t.back, inBar: true }}>
      {body}
    </LookPage>
  );
}

function Version({ version: v }: { version: VersionFeedback }) {
  const leaf = leafDate(v.submittedAt);
  return (
    <section className={styles.version} data-feedback-version={v.n}>
      <div>
        {leaf ? <p className={sheet.big} aria-hidden="true"><b>{leaf.day}</b><span>{homeText.monthsShort[leaf.month - 1]}</span></p> : null}
        <h2>{fill(t.version, { n: v.n, date: day(v.submittedAt) })}</h2>
        {v.afterDeadline ? <p className={sheet.warn}>{t.afterDeadline}</p> : null}
        {v.withdrawnAt !== null ? <p className={look.quiet}>{fill(t.withdrawn, { date: day(v.withdrawnAt) })}</p> : null}
      </div>
      {v.feedback.length === 0 ? <p className={look.quiet}>{t.noFeedback}</p> : <Items items={v.feedback} />}
    </section>
  );
}

function Items({ items }: { items: readonly FeedbackItem[] }) {
  return (
    <ol className={styles.items}>
      {items.map((item) => (
        <li key={`${item.kind}-${item.at}`} className={sheet.plain} data-feedback-item={item.kind}>
          {item.kind === "return" ? (
            <>
              <h3>{fill(t.returned, { date: day(item.at) })}</h3>
              <p className={styles.words}>{item.comment}</p>
              <p className={sheet.over}>{item.dueAt === null ? t.noDue : fill(t.due, { date: day(item.dueAt) })}</p>
            </>
          ) : (
            <>
              <h3>{fill(t.assessment, { date: day(item.at) })}</h3>
              <p className={styles.words}>{item.feedback || (item.byCriterion ? t.byCriterion : t.noComment)}</p>
              {item.corrected ? <p className={sheet.over}>{t.corrected}</p> : null}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
