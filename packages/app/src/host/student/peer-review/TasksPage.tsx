"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";

import { leafDate } from "../home/format";
import { homeText } from "../home/messages.hr";
import { ICONS } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import { Marks, Denied, Lines, notAnswer, PeerFrame } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import { dueLabel, mayWrite, taskStatus, workNumber } from "./model";
import { readTasks, type Read, type TasksView } from "./read";
import styles from "./Peer.module.css";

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
  const pending = notAnswer(read, retry);
  const frame = (children: ReactNode) => (
    <PeerFrame title={t.title} lede={t.lead} back={{ href: appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}`), label: t.back }}>{children}</PeerFrame>
  );
  if (pending !== null || read === null || read.kind !== "ok") return frame(pending);
  const view = read.view;
  // The work to write about first carries the page's one main button.
  const first = view.tasks.findIndex((task) => mayWrite(view, task));

  return frame(
    <div className={styles.desk}>
      <section aria-labelledby="recenzije-popis">
        <h2 id="recenzije-popis" className={look.sr}>{t.list.title}</h2>
        {view.state === "disabled" && <p data-testid="peer-review-disabled">{t.list.disabled}</p>}
        {view.state === "none" && <p data-testid="peer-review-none">{t.list.none}</p>}
        {view.state === "closed" && <p role="status" data-testid="peer-review-closed">{t.list.closed}</p>}
        {view.tasks.length > 0 && (
          <ul className={styles.tasks}>
            {view.tasks.map((task, i) => {
              const n = String(workNumber(i));
              const revise = task.moderated && task.moderation === "returned";
              const leaf = leafDate(task.dueAt);
              return (
                <li key={task.taskId}>
                  <div className={styles.task}>
                    <span className={look.day} aria-hidden="true">{leaf ? <><b>{leaf.day}</b><small>{homeText.monthsShort[leaf.month - 1]}</small></> : null}</span>
                    <div>
                      <h3>{t.list.workLabel.replace("{n}", n)}</h3>
                      <p className={look.quiet}>{t.list.due.replace("{date}", dueLabel(task.dueAt, region))}</p>
                    </div>
                    <span data-testid="peer-review-task" data-state={task.state} className={task.state === "pending" && view.state === "open" ? styles.waits : look.quiet}>{taskStatus(view, task)}</span>
                    {mayWrite(view, task) ? (
                      <a className={i === first ? `${look.btn} ${look.main}` : look.btn} href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/rad/${encodeURIComponent(task.taskId)}`)}
                        aria-label={(revise ? t.moderation.reviseAria : t.list.writeAria).replace("{n}", n)}>
                        {revise ? t.moderation.revise : t.list.write}{ICONS.arrow}
                      </a>
                    ) : null}
                  </div>
                  {task.moderated && task.moderation ? <Moderated task={task} /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <div className={sheet.side}>
        {view.state !== "disabled" && <p><a className={look.btn} href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/primljene`)} data-testid="received-link">{t.list.receivedLink}{ICONS.arrow}</a></p>}
        <Marks />
        {view.tasks.some(task => task.moderated) && <p className={sheet.fine}>{t.moderation.info}</p>}
      </div>
    </div>,
  );
}

/** What the teacher asked for, the review itself and the author's anonymous answer, under the work they are about. */
function Moderated({ task }: { task: TasksView["tasks"][number] }) {
  if (!task.moderated) return null;
  const reason = task.moderation === "returned" ? task.reason : null;
  const response = task.moderation === "approved" ? task.response : null;
  if (!reason && !response && !task.byRubric) return null;
  return (
    <div className={styles.told}>
      {reason && (
        <section>
          <h4>{t.moderation.reason}</h4>
          <Lines text={reason} />
          <p className={sheet.fine}>{t.moderation.reasonNote}</p>
        </section>
      )}
      {response && <section><h4>{t.moderation.author}</h4><Lines text={response} /></section>}
      {task.byRubric && <details>
        <summary>{t.moderation.review}</summary>
        <div className={`${sheet.sheet} ${styles.own}`}>
          {task.byRubric.map(r => <section key={r.key}><h4>{r.label}</h4><Lines text={r.text} /></section>)}
          {task.general && <section><h4>{t.work.general}</h4><Lines text={task.general} /></section>}
        </div>
      </details>}
    </div>
  );
}
