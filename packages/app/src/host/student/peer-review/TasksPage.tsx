"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Card, LinkArrow, ListRow, ListRows, Tag } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";

import { Marks, Denied, Lines, notAnswer, PeerFrame } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import { dueLabel, mayWrite, taskStatus, workNumber } from "./model";
import { readTasks, type Read, type TasksView } from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

/**
 * Student: "Recenzija radova" of one assignment (WEB-V19-RECENZIJA-STUDENT, over student.peer-review-tasks.get).
 * The works the teacher allocated, as "Rad 1, 2, …" with the deadline and whether the review was sent; a link to
 * write the review while the round is open, and a link to the reviews received. Loading and error are not "no
 * works". `call` is for tests.
 */
export default function TasksPage({ assignmentId, call = defaultCall }: { assignmentId: string; call?: () => Api }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova`);
  const [read, setRead] = useState<Read<TasksView> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readTasks(call(), assignmentId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setRead(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, assignmentId]);
  const retry = useCallback(() => { setRead(null); setAttempt((n) => n + 1); }, []);

  if (read?.kind === "denied") return <Denied />;
  const pending = notAnswer(read, t.list.title, retry);
  const frame = (children: ReactNode) => (
    <PeerFrame title={t.title} lede={t.lead} back={{ href: appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}`), label: t.back }}>{children}</PeerFrame>
  );
  if (pending !== null || read === null || read.kind !== "ok") return frame(pending);
  const view = read.view;
  const received = <p><a href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/primljene`)} data-testid="received-link">{t.list.receivedLink}<LinkArrow /></a></p>;

  return frame(
    <>
      <Card level={2} title={t.list.title}>
        <Marks />
        {view.tasks.some(task => task.moderated) && <p>{t.moderation.info}</p>}
        {view.state === "disabled" && <p data-testid="peer-review-disabled">{t.list.disabled}</p>}
        {view.state === "none" && <p data-testid="peer-review-none">{t.list.none}</p>}
        {view.state === "closed" && <p role="status" data-testid="peer-review-closed">{t.list.closed}</p>}
        {view.tasks.length > 0 && (
          <ListRows look="card" label={t.list.title}>
            {view.tasks.map((task, i) => (
              <ListRow
                key={task.taskId}
                name={t.list.workLabel.replace("{n}", String(workNumber(i)))}
                meta={t.list.due.replace("{date}", dueLabel(task.dueAt, region))}
                status={(
                  <span data-testid="peer-review-task" data-state={task.state}>
                    <Tag tone={task.state === "pending" && view.state === "open" ? "open" : "neutral"}>{taskStatus(view, task)}</Tag>
                  </span>
                )}
                action={mayWrite(view, task) ? (
                  <a className="btn" href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/rad/${encodeURIComponent(task.taskId)}`)}
                    aria-label={(task.moderated && task.moderation === "returned" ? t.moderation.reviseAria : t.list.writeAria).replace("{n}", String(workNumber(i)))}>
                    {task.moderated && task.moderation === "returned" ? t.moderation.revise : t.list.write}<LinkArrow />
                  </a>
                ) : undefined}
              />
            ))}
          </ListRows>
        )}
      </Card>
      {view.tasks.map((task, i) => task.moderated && task.moderation && (
        <Card key={task.taskId} level={2} title={t.list.workLabel.replace("{n}", String(workNumber(i)))}>
          {task.moderation === "returned" && task.reason && (
            <section>
              <h3>{t.moderation.reason}</h3>
              <Lines text={task.reason} />
              <p>{t.moderation.reasonNote}</p>
            </section>
          )}
          {task.byRubric && <details>
            <summary>{t.moderation.review}</summary>
            {task.byRubric.map(r => <section key={r.key}><h3>{r.label}</h3><Lines text={r.text} /></section>)}
            {task.general && <section><h3>{t.work.general}</h3><Lines text={task.general} /></section>}
          </details>}
          {task.moderation === "approved" && task.response && (
            <section>
              <h3>{t.moderation.author}</h3>
              <Lines text={task.response} />
            </section>
          )}
        </Card>
      ))}
      {view.state !== "disabled" && received}
    </>,
  );
}
