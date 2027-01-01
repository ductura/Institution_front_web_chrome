"use client";

import Rounds from "../../../shared/rounds/Rounds";
import { LateLines, LateNotice } from "../../../shared/late-submissions/LateLines";
import { readLate, useLate } from "../../../shared/late-submissions/late";

import { useEffect, useState } from "react";
import { Card, PageState, TaskCard, TaskCardList } from "@ductura/ui";

import { entryOf, readContents, useContents } from "../../../shared/submission-contents/contents";
import { ContentsNotice, SubmissionContents } from "../../../shared/submission-contents/SubmissionContents";
import { readReflections, reflectionOf, useReflections, useThreads, type ThreadsReader } from "../../../shared/submission-reflections/reflections";
import { ReflectionNotice, SubmissionReflection } from "../../../shared/submission-reflections/SubmissionReflection";
import type { HistoryCall, HistoryEvent, HistoryRead } from "./contract";
import { readSubmissionHistory } from "./contract";
import { historyText as t } from "./messages.hr";
import { useRegion } from "../../../settings/region/use-region";
import { leafOf } from "../../../student/home/taskCard";
import styles from "./history.module.css";
import { eventText, eventTime, failureMessage, newestFirst } from "./model";

/**
 * The teacher's history of one student's work on an assignment: each submission and each
 * withdrawal with its attempt, revision and record time (WEB-1903; P-D3; LOK-WEB-21). Read only.
 */
export default function SubmissionHistory(
  { call, assignmentId, studentId, threadsOf }: { call: HistoryCall; assignmentId: string; studentId: string; threadsOf?: ThreadsReader },
) {
  const region = useRegion("hr");
  const key = `${assignmentId}/${studentId}`;
  const [state, setState] = useState<{ key: string; read: HistoryRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const read = state?.key === key ? state.read : null;

  const history = read !== null && "events" in read && read.events.length > 0 ? read : null;
  const contents = useContents(history, () =>
    readContents("teacher.submission-contents.get", () =>
      call("teacher.submission-contents.get", { params: { assignmentId, studentId }, query: undefined, body: undefined })));
  const reflections = useReflections(history, () =>
    readReflections("teacher.submission-reflections.get", () =>
      call("teacher.submission-reflections.get", { params: { assignmentId, studentId }, query: undefined, body: undefined })));
  // With the names hidden the history names no document, so the linked comments are only counted.
  const documentId = history?.kind === "ready" ? history.events.flatMap((e) => e.documentId ?? []).at(-1) : undefined;
  const linked = reflections.read?.kind === "ready" && reflections.read.reflections.some((one) => one.threadIds.length > 0);
  const threads = useThreads(documentId, linked, 0, threadsOf);
  const made = (e: Pick<HistoryEvent, "kind" | "attempt" | "revision">) => {
    const reflection = reflectionOf(reflections.read, e.attempt, e.revision);
    if (e.kind === "withdrawal" || (reflection === undefined && entryOf(contents.read, e.attempt, e.revision) === undefined)) return null;
    return <>
      <SubmissionContents read={contents.read} attempt={e.attempt} revision={e.revision} />
      <SubmissionReflection reflection={reflection} threads={threads} />
    </>;
  };

  useEffect(() => {
    let live = true;
    void readSubmissionHistory(call, assignmentId, studentId)
      .then((next) => { if (live) setState({ key, read: next }); })
      .catch(() => { if (live) setState({ key, read: { kind: "nepoznato" } }); });
    return () => { live = false; };
  }, [call, assignmentId, studentId, key, attempt]);

  // 5-M21: only a history with a submission after the deadline asks how late it was and under which rule.
  const late = useLate(key, read?.kind === "ready" && read.events.some((e) => e.afterDeadline === true), () =>
    readLate("teacher.late-submissions.get", () =>
      call("teacher.late-submissions.get", { params: { assignmentId, studentId }, query: undefined, body: undefined })));

  if (read !== null && read.kind !== "ready" && read.kind !== "zadrzano") {
    return <PageState kind="error" text={failureMessage(read)} retryLabel={t.retry} onRetry={() => { setState(null); setAttempt((n) => n + 1); }} />;
  }
  return (
    <Card level={2} title={t.title}>
      {read?.kind === "ready" && <Rounds teacher events={read.events} />}
      <ContentsNotice state={contents} />
      <ReflectionNotice state={reflections} />
      <div className={styles.history}>
      <LateNotice late={late} />
      {read === null ? <p role="status" className="meta">{t.loading}</p>
        : read.events.length === 0 ? <p className="meta">{t.empty}</p>
          : read.kind === "zadrzano" ? (
            <>
              <TaskCardList label={t.caption}>
                {read.events.map((e, i) => (
                  <TaskCard key={i} as="li" slot={e.kind === "withdrawal" ? 4 : 2} marks={{ "data-event": e.kind }}
                    leaf={null} title={eventText(e)} meta={t.withheldMeta(e.attempt, e.revision)} foot={made(e)} />
                )).reverse()}
              </TaskCardList>
              <p className="meta">{t.withheldNote}</p>
            </>
          ) : (
            <TaskCardList label={t.caption}>
              {newestFirst(read.events).map((e: HistoryEvent) => (
                <TaskCard key={e.id} as="li" slot={e.kind === "withdrawal" ? 4 : 2} marks={{ "data-event": e.kind }}
                  leaf={leafOf(e.at)}
                  title={eventText(e)} meta={t.eventMeta(e.attempt, e.revision, eventTime(e, region))}
                  foot={e.kind === "submission" && e.afterDeadline === true && late.read?.kind === "ready" ? <>{made(e)}<LateLines late={late} submissionId={e.submissionId} when={(at) => region.dateTime(at)} /></> : made(e)} />
              ))}
            </TaskCardList>
          )}
      </div>
    </Card>
  );
}
