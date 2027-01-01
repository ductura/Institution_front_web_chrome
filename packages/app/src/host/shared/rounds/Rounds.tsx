"use client";

import { Acceptance } from "./Acceptance";
import { useMemo, useState } from "react";
import { createApi } from "@/client/api";
import type { TimeMachineBlock } from "@/client/time-machine";
import { changedRows } from "@/components/editor/diff/pair-blocks";
import { wordDiff } from "../text-diff/word-diff";
import ParagraphRounds from "../paragraph-origin/ParagraphRounds";
import s from "./rounds.module.css";

type Event = {
  kind: "submission" | "withdrawal"; submissionId: string; revision: number; attempt: number; documentId?: string;
};

export function ordered(events: readonly Event[]) {
  const withdrawn = new Set(events.filter(e => e.kind === "withdrawal").map(e => e.submissionId));
  return events.filter(e => e.kind === "submission").sort((a, b) => a.attempt - b.attempt)
    .map(e => ({ ...e, label: "Predaja " + e.attempt + " (V" + e.revision + ")" +
      (withdrawn.has(e.submissionId) ? ", povučena" : "") }));
}

export async function compare(a: Event, b: Event) {
  if (!a.documentId || a.documentId !== b.documentId || a.attempt >= b.attempt || a.revision > b.revision) return null;
  if (a.revision === b.revision) return [];
  const response = await createApi()("work.compare.get", {
    params: { documentId: a.documentId }, query: { from: String(a.revision), to: String(b.revision) }, body: undefined,
  });
  return response.ok && response.body.from === a.revision && response.body.to === b.revision ? response.body.blocks : null;
}

function Diff({ blocks }: { blocks: TimeMachineBlock[] }) {
  const [limit, setLimit] = useState(8);
  const rows = useMemo(() => changedRows(blocks), [blocks]);
  if (!rows.length) return <p role="status">Nema razlika u tekstu.</p>;
  return <>
    {rows.slice(0, limit).map(({ before, after }, i) => {
      const parts = before && after ? wordDiff(before, after) : null;
      return <div key={i} className={s.paper}>
        {before !== undefined && <div><b>Prije</b>{parts ? parts.map((p, j) => p.kind === "added" ? null :
          p.kind === "removed" ? <del key={j}>{p.text}</del> : p.text) : <del>{before || "Prazan odlomak"}</del>}</div>}
        {after !== undefined && <div><b>Poslije</b>{parts ? parts.map((p, j) => p.kind === "removed" ? null :
          p.kind === "added" ? <ins key={j}>{p.text}</ins> : p.text) : <ins>{after || "Prazan odlomak"}</ins>}</div>}
      </div>;
    })}
    {limit < rows.length && <button type="button" onClick={() => setLimit(limit + 8)}>Prikaži još izmjena</button>}
  </>;
}

function Result({ a, b }: { a: Event; b: Event }) {
  const [data, setData] = useState<TimeMachineBlock[] | null>();
  const [busy, setBusy] = useState(false);
  if (!a.documentId || a.documentId !== b.documentId) return <p>Za usporedbu su potrebne dvije potvrde istog rada.</p>;
  if (data) return <Diff blocks={data} />;
  return <>
    {data === null && <p role="status">Usporedba nije dostupna.</p>}
    <button type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      setData(await compare(a, b).catch(() => null));
      setBusy(false);
    }}>{busy ? "Uspoređujem…" : data === null ? "Pokušaj ponovno" : "Usporedi tekst"}</button>
  </>;
}

function Comparison({ events }: { events: readonly Event[] }) {
  const list = ordered(events);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  if (list.length < 2) return null;
  const a = list.slice(0, -1).find(x => x.submissionId === from) ?? list[list.length - 2]!;
  const later = list.filter(x => x.attempt > a.attempt);
  const b = later.find(x => x.submissionId === to) ?? later.at(-1);
  if (!b) return null;
  return <details className={s.rounds}>
    <summary>Usporedi predaje</summary>
    <div className={s.pair}>
      <label>Ranija predaja<select value={a.submissionId} onChange={e => setFrom(e.target.value)}>
        {list.slice(0, -1).map(x => <option key={x.submissionId} value={x.submissionId}>{x.label}</option>)}
      </select></label>
      <label>Kasnija predaja<select value={b.submissionId} onChange={e => setTo(e.target.value)}>
        {later.map(x => <option key={x.submissionId} value={x.submissionId}>{x.label}</option>)}
      </select></label>
    </div>
    <Result key={JSON.stringify([a, b])} a={a} b={b} />
  </details>;
}

export default function Rounds({ events, teacher = false }: { events: readonly Event[]; teacher?: boolean }) {
  const last = events.at(-1);
  return <>
    {last?.kind === "submission" && last.documentId &&
      <Acceptance key={JSON.stringify([last.documentId, last.submissionId, last.revision, teacher])}
        documentId={last.documentId} submissionId={last.submissionId} revision={last.revision}
        attempt={last.attempt} teacher={teacher} />}
    <Comparison events={events} />
    {last?.kind === "submission" && last.documentId && ordered(events).length > 1 &&
      <ParagraphRounds key={last.documentId} documentId={last.documentId}
        rounds={ordered(events).filter(e => e.documentId === last.documentId)} />}
  </>;
}
