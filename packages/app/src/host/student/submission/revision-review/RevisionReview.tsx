import { useEffect, useState, type ReactNode } from "react";
import { createApi } from "@/client/api";
import { listComments } from "@/client/comments";
import { readRevisionDue } from "@/client/revision-due";
import type { TimeMachineBlock } from "@/client/time-machine";
import { wordDiff } from "../../../teacher/n11/model";
import type { Plan } from "../../../shared/revision-plan/SharedPlan";
import s from "./review.module.css";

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

export function changedRows(blocks: readonly TimeMachineBlock[]) {
  const rows: { before?: string; after?: string }[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    if (block.change === "unchanged") continue;
    const next = blocks[i + 1];
    if (block.change === "removed" && next?.change === "added" && next.kind === block.kind && next.level === block.level) {
      rows.push({ before: block.text, after: next.text });
      i++;
    } else rows.push(block.change === "removed" ? { before: block.text } : { after: block.text });
  }
  return rows;
}

function Difference({ before, after }: { before?: string; after?: string }) {
  const parts = before && after ? wordDiff(before, after) : null;
  return <li className={s.diff}>
    {before !== undefined && <><b>Prije</b><div>{parts ? parts.map((p, i) => p.kind === "added" ? null :
      p.kind === "removed" ? <del key={i}>{p.text}</del> : p.text) : <del>{before || "Prazan odlomak"}</del>}</div></>}
    {after !== undefined && <><b>Sada</b><div>{parts ? parts.map((p, i) => p.kind === "removed" ? null :
      p.kind === "added" ? <ins key={i}>{p.text}</ins> : p.text) : <ins>{after || "Prazan odlomak"}</ins>}</div></>}
  </li>;
}

function Changes({ work, assignmentId, round }: Comparison) {
  const [data, setData] = useState<Awaited<ReturnType<typeof changedText>>>();
  const [limit, setLimit] = useState(8);
  const [attempt, retry] = useState(0);
  const { documentId, revision } = work;
  useEffect(() => {
    let active = true;
    void changedText({ work: { documentId, revision }, assignmentId, round }).catch(() => null).then(result => { if (active) setData(result); });
    return () => { active = false; };
  }, [documentId, revision, attempt, assignmentId, round]);
  if (data === undefined) return <p role="status">Uspoređujem tekst…</p>;
  if (!data) return <p role="status">Usporedba nije dostupna. <button type="button" onClick={() => {
    setData(undefined); retry(n => n + 1);
  }}>Pokušaj ponovno</button></p>;
  const rows = changedRows(data.blocks);
  return <>
    <p>Zadnja predaja V{data.from} i spremljeni tekst V{revision}. Novije lokalne izmjene nisu uključene.</p>
    {!rows.length ? <p>Nema promjena u tekstu.</p> :
      <ol>{rows.slice(0, limit).map((row, i) => <Difference key={i} {...row} />)}</ol>}
    {rows.length > limit && <button type="button" onClick={() => setLimit(n => n + 8)}>Prikaži još izmjena</button>}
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

export function planSummary(todo: number, waiting: number) {
  if (!todo && !waiting) return "Sve stavke plana su prihvaćene.";
  if (!todo) return "Odgovorili ste na sve stavke. Preostaje nastavnikov pregled.";
  if (!waiting) return "Otvorite „Za doradu” i provjerite što još treba izmijeniti.";
  return "Preostale upute su pod „Za doradu”. Poslani odgovori čekaju nastavnikov pregled.";
}

function Items({ items, actionable = false }: { items: Item[]; actionable?: boolean }) {
  return items.length ? <ul>{items.map((item, index) => {
    const last = item.steps.at(-1);
    const next = actionable && items[index + 1];
    return <li key={item.id} tabIndex={actionable ? -1 : undefined}>
      <small>{!last ? "Bez odgovora" : last.kind === "decision" ? "Vraćeno na doradu" :
        last.state === "kept" ? "Vaš odgovor · Zadržano" : "Vaš odgovor · Izmijenjeno"}</small>
      <b>{item.position}. {item.text}</b>
      {last?.text && <div>{last.kind === "decision" && <span>Nastavnik piše – </span>}{last.text}</div>}
      {next && <button type="button" className={s.next} onClick={event => {
        const target = event.currentTarget.closest("li")?.nextElementSibling;
        if (target instanceof HTMLElement) {
          target.focus({ preventScroll: true });
          target.scrollIntoView?.({ block: "start" });
        }
      }}>Sljedeća stavka za doradu ({next.position})</button>}
    </li>;
  })}</ul> : <p>Nema stavki u ovoj skupini.</p>;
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
  if (!round) return null;
  const groups = plan && plan !== "unavailable" ? { ...pendingItems(plan.items), revision: plan.revision, total: plan.items.length } : null;
  return <section aria-label="Pregled dorade" className={s.review}>
    <div className={s.title}>Pregled dorade <span>{round}. krug</span></div>
    <p>Otvoreni komentari i stavke plana ne blokiraju predaju.</p>
    {groups && <>
      <p className={s.progress}>Zadnji plan, V{groups.revision}. Prihvaćeno {groups.total - groups.todo.length - groups.waiting.length} od {groups.total}.</p>
      {groups.total > 0 && <p role="status">{planSummary(groups.todo.length, groups.waiting.length)}</p>}
      <Group title="Za doradu" count={groups.todo.length}><Items items={groups.todo} actionable /></Group>
      <Group title="Čeka pregled nastavnika" count={groups.waiting.length}><Items items={groups.waiting} /></Group>
    </>}
    <Group title="Izmjene teksta od zadnje predaje"><Changes key={`${round}/${work.revision}`} work={work} assignmentId={assignmentId} round={round} /></Group>
    {comments && <Group title="Otvoreni komentari nastavnika" count={comments.length}>
      {!comments.length ? <p>Nema otvorenih komentara.</p> : <ul>{comments.map(t => <li key={t.id}>
        {t.comments[0]?.body}
        {t.anchor && <q>{t.anchor.quote}</q>}
        {t.state === "answered" && <small>Odgovor poslan</small>}
      </li>)}</ul>}
    </Group>}
    {plan === null && <p>Nema objavljenog plana dorade.</p>}
    {(comments === undefined || plan === undefined) && <p role="status">Učitavam pregled…</p>}
    {comments === null && <p>Komentari nisu dostupni.</p>}
    {plan === "unavailable" && <p>Plan dorade nije dostupan.</p>}
    {(comments === null || plan === "unavailable") && <button type="button" onClick={() => { setPlan(undefined); setComments(undefined); retry(n => n + 1); }}>Osvježi pregled</button>}
  </section>;
}
