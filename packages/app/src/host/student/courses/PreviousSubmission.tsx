"use client";

import { useEffect, useId, useState } from "react";
import { createApi } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/index";
import { VERIFY_PATH, verifyHref } from "../../public/verify/model";
import { useHost } from "../../context";
import { homeText } from "../home/messages.hr";
import { historyText } from "../submission/history/messages.hr";
import { isFingerprint, receiptView } from "../submission/receipt/model";
import { receiptText } from "../submission/receipt/messages.hr";
import type { CourseAssignment } from "./courseRead";
import { coursesText } from "./messages.hr";
import { ROW_ACTION } from "./model";
import page from "./coursePage.module.css";

// Returns close the live submission. Read a historical receipt only on expansion.
// createApi validates the response schema. Also bind it to this task and attempt.
async function previous(a: CourseAssignment, returnedAt?: string) {
  const call = createApi();
  const assignmentId = a.assignmentId.toLowerCase();
  const list = await call("student.assignments.get", { params: undefined, query: undefined, body: undefined });
  const task = list.ok && list.body.courses.find(c => c.id === a.courseId)?.assignments.find(t => t.id === assignmentId);
  if (!task) return null;
  if (task.noticeFirst) return "notice" as const;
  const history = await call("student.submission-history.get", { params: { assignmentId }, query: undefined, body: undefined });
  if (!history.ok) return null;
  const events = history.body.events;
  const latest = events.reduce((max, e) => Math.max(max, e.attempt), 0);
  const candidates = events.filter(e => e.attempt === latest);
  const event = candidates[0];
  if (candidates.length !== 1 || event?.kind !== "submission" || !event.receipt) return null;
  const p = event.receipt.payload;
  if (p.assignmentId !== assignmentId || p.submissionId !== event.submissionId || p.revision !== event.revision ||
      Date.parse(p.requestedAt) !== Date.parse(event.at) || p.afterDeadline !== event.afterDeadline ||
      (returnedAt && !(Date.parse(event.at) < Date.parse(returnedAt))) ||
      events.some(e => e.kind === "withdrawal" && e.submissionId === event.submissionId)) return null;
  const view = receiptView({ kind: "potvrdeno", receipt: event.receipt });
  return view.kind === "potvrdeno" && isFingerprint(view.fingerprint) ? { view, revision: p.revision, submissionId: event.submissionId } : null;
}

type Props = { task: CourseAssignment; returnedAt?: string };

function History({ task, returnedAt }: Props) {
  const { base } = useHost();
  const [read, setRead] = useState<Awaited<ReturnType<typeof previous>>>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    void previous(task, returnedAt).catch(() => null).then(result => { if (live) setRead(result); });
    return () => { live = false; };
  }, [task, returnedAt, attempt]);
  if (read === undefined) return <p role="status">{historyText.loading}</p>;
  if (read === "notice") return <a href={appHref(base, `/student/zadatak/${encodeURIComponent(task.assignmentId)}`)}>{ROW_ACTION.notice.label}</a>;
  if (!read) return <div><p role="status">{receiptText.error}</p>
    <button className="btn secondary" type="button" onClick={() => { setRead(undefined); retry(n => n + 1); }}>{historyText.retry}</button></div>;
  return <div>
    <b>{historyText.version.replace("{n}", String(read.revision))}</b>
    <dl>{read.view.rows.map(row => <div key={row.id}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
    </dl>
    {read.view.gaps && <p>{receiptText.gaps}</p>}
    <a href={verifyHref(appHref(base, VERIFY_PATH), read.submissionId, read.view.fingerprint)}>{receiptText.verifyTitle}</a>
  </div>;
}

export function PreviousSubmission({ task, returnedAt }: Props) {
  const [open, toggle] = useState(false);
  const id = useId();
  return <div className={page.previous}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => toggle(!open)}
      aria-label={coursesText.openNamed.replace("{action}", homeText.previousReceipt).replace("{title}", task.title)}>
      {homeText.previousReceipt}<span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    <div id={id} hidden={!open}>{open && <History key={task.assignmentId + ":" + (returnedAt ?? "")} task={task} returnedAt={returnedAt} />}</div>
  </div>;
}
