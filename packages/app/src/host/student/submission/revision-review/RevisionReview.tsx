import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createApi } from "@/client/api";
import { listComments } from "@/client/comments";
import { readRevisionDue } from "@/client/revision-due";
import type { TimeMachineBlock } from "@/client/time-machine";
import { changedRows } from "@/components/editor/diff/pair-blocks";
import { wordDiff } from "../../../shared/text-diff/word-diff";
import type { Plan } from "../../../shared/revision-plan/SharedPlan";
import { reviewText } from "./messages.hr";
import s from "./review.module.css";
import { useReviewWords, type ReviewWords } from "./words";

type Item = Plan["items"][number];
type Work = { documentId: string; revision: number };

export function pendingItems(items: readonly Item[]) {
  const waiting: Item[] = [], todo: Item[] = [];
  for (const item of items) {
    const step = item.steps.at(-1);
    if (step?.state === "accepted") continue;
    (step?.kind === "response" ? waiting : todo).push(item);
  }
  return { waiting, todo };
}

type Comparison = { work: Work; assignmentId: string; round: number };

export async function changedText({ work: { documentId, revision }, assignmentId, round }: Comparison) {
  // A returned submission is no longer live in work.versions. The history retains its attempt.
  const history = await createApi()("student.submission-history.get", {
    params: { assignmentId }, query: undefined, body: undefined,
  });
  if (!history.ok) return null;
  const event = history.body.events.find(e => e.kind === "submission" && e.attempt === round);
  if (!event || event.kind !== "submission" || event.revision > revision) return null;
  if (event.receipt && event.receipt.payload.documentId !== documentId) return null;
  const from = event.revision;
  if (from === revision) return { from, blocks: [] };
  const result = await createApi()("work.compare.get", {
    params: { documentId }, query: { from: String(from), to: String(revision) }, body: undefined,
  });
  if (!result.ok || result.body.from !== from || result.body.to !== revision) return null;
  return { from, blocks: result.body.blocks };
}

function Difference({ before, after, t }: { before?: string; after?: string; t: ReviewWords }) {
  const parts = before && after ? wordDiff(before, after) : null;
  return <li className={s.diff}>
    {before !== undefined && <><b>{t.before}</b><div>{parts ? parts.map((p, i) => p.kind === "added" ? null :
      p.kind === "removed" ? <del key={i}>{p.text}</del> : p.text) : <del>{before || t.emptyParagraph}</del>}</div></>}
    {after !== undefined && <><b>{t.after}</b><div>{parts ? parts.map((p, i) => p.kind === "removed" ? null :
      p.kind === "added" ? <ins key={i}>{p.text}</ins> : p.text) : <ins>{after || t.emptyParagraph}</ins>}</div></>}
  </li>;
}

function Changes({ work, assignmentId, round, t }: Comparison & { t: ReviewWords }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof changedText>>>();
  const [limit, setLimit] = useState(8);
  const [attempt, retry] = useState(0);
  const { documentId, revision } = work;
  useEffect(() => {
    let active = true;
    void changedText({ work: { documentId, revision }, assignmentId, round }).catch(() => null).then(result => { if (active) setData(result); });
    return () => { active = false; };
  }, [documentId, revision, attempt, assignmentId, round]);
  const rows = useMemo(() => changedRows(data?.blocks ?? []), [data]);
  if (data === undefined) return <p role="status">{t.comparing}</p>;
  if (!data) return <p role="status">{t.compareFailed} <button type="button" onClick={() => {
    setData(undefined); retry(n => n + 1);
  }}>{t.retry}</button></p>;
  return <>
    <p>{t.compared.replace("{from}", String(data.from)).replace("{to}", String(revision))}</p>
    {!rows.length ? <p>{t.noChanges}</p> :
      <ol>{rows.slice(0, limit).map((row, i) => <Difference key={i} {...row} t={t} />)}</ol>}
    {rows.length > limit && <button type="button" onClick={() => setLimit(n => n + 8)}>{t.more}</button>}
  </>;
}

function Group({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{title}{count !== undefined && <strong>{count}</strong>}</summary>
    {open && <div className={s.content}>{children}</div>}
  </details>;
}

async function commentsFor(documentId: string) {
  const result = await listComments(documentId);
  return result.kind === "ok" ? result.threads.filter(t => t.state !== "resolved" &&
    t.comments[0]?.role === "teacher" && t.comments[0].body) : null;
}

async function planFor(documentId: string) {
  const result = await createApi()("work.revision-plans.get", { params: { documentId }, query: undefined, body: undefined });
  return result.ok ? result.body.plans.at(-1) ?? null : "unavailable" as const;
}

export function planSummary(todo: number, waiting: number, t: ReviewWords = reviewText) {
  if (!todo && !waiting) return t.allAccepted;
  if (!todo) return t.allAnswered;
  if (!waiting) return t.openTodo;
  return t.restWaiting;
}

function Items({ items, actionable = false, t }: { items: Item[]; actionable?: boolean; t: ReviewWords }) {
  return items.length ? <ul>{items.map((item, index) => {
    const last = item.steps.at(-1);
    const next = actionable && items[index + 1];
    return <li key={item.id} tabIndex={actionable ? -1 : undefined}>
      <small>{!last ? t.noAnswer : last.kind === "decision" ? t.returned :
        last.state === "kept" ? t.kept : t.changed}</small>
      <b>{item.position}. {item.text}</b>
      {last?.text && <div>{last.kind === "decision" && <span>{t.teacherWrites}</span>}{last.text}</div>}
      {next && <button type="button" className={s.next} onClick={event => {
        const target = event.currentTarget.closest("li")?.nextElementSibling;
        if (target instanceof HTMLElement) {
          target.focus({ preventScroll: true });
          target.scrollIntoView?.({ block: "start" });
        }
      }}>{t.next.replace("{n}", String(next.position))}</button>}
    </li>;
  })}</ul> : <p>{t.noItems}</p>;
}

// Advisory only. This component never writes to the work or changes a submission gate.
export function RevisionReview(props: { work: Work; assignmentId: string }) {
  return <ReviewForDocument key={props.work.documentId} {...props} />;
}

function ReviewForDocument({ work, assignmentId }: { work: Work; assignmentId: string }) {
  const [round, setRound] = useState<number | null>(null);
  const [comments, setComments] = useState<Awaited<ReturnType<typeof commentsFor>>>();
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof planFor>>>();
  const [attempt, retry] = useState(0);
  const { documentId } = work;
  const t = useReviewWords();
  useEffect(() => {
    let active = true;
    void readRevisionDue(documentId).then(due => {
      if (!active) return;
      if (due.kind !== "ready" || !due.returned) {
        setRound(null);
        return;
      }
      setRound(due.returned.round);
      void commentsFor(documentId).catch(() => null).then(value => { if (active) setComments(value); });
      void planFor(documentId).then(value => { if (active) setPlan(value); }, () => { if (active) setPlan("unavailable"); });
    });
    return () => { active = false; };
  }, [documentId, attempt]);
  if (!round || !t) return null;
  const groups = plan && plan !== "unavailable" ? { ...pendingItems(plan.items), revision: plan.revision, total: plan.items.length } : null;
  return <section aria-label={t.name} className={s.review}>
    <div className={s.title}>{t.name} <span>{t.round.replace("{n}", String(round))}</span></div>
    <p>{t.advisory}</p>
    {groups && <>
      <p className={s.progress}>{t.progress.replace("{revision}", String(groups.revision))
        .replace("{done}", String(groups.total - groups.todo.length - groups.waiting.length)).replace("{total}", String(groups.total))}</p>
      {groups.total > 0 && <p role="status">{planSummary(groups.todo.length, groups.waiting.length, t)}</p>}
      <Group title={t.todo} count={groups.todo.length}><Items items={groups.todo} actionable t={t} /></Group>
      <Group title={t.waiting} count={groups.waiting.length}><Items items={groups.waiting} t={t} /></Group>
    </>}
    <Group title={t.changes}><Changes key={`${round}/${work.revision}`} work={work} assignmentId={assignmentId} round={round} t={t} /></Group>
    {comments && <Group title={t.comments} count={comments.length}>
      {!comments.length ? <p>{t.noComments}</p> : <ul>{comments.map(thread => <li key={thread.id}>
        {thread.comments[0]?.body}
        {thread.anchor && <q>{thread.anchor.quote}</q>}
        {thread.state === "answered" && <small>{t.answered}</small>}
      </li>)}</ul>}
    </Group>}
    {plan === null && <p>{t.noPlan}</p>}
    {(comments === undefined || plan === undefined) && <p role="status">{t.loading}</p>}
    {comments === null && <p>{t.commentsFailed}</p>}
    {plan === "unavailable" && <p>{t.planFailed}</p>}
    {(comments === null || plan === "unavailable") && <button type="button" onClick={() => { setPlan(undefined); setComments(undefined); retry(n => n + 1); }}>{t.reload}</button>}
  </section>;
}
