"use client";

import { Button, DatePicker, TextArea } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { zagrebWall } from "@/lib/i18n/zagreb";
import { doradaMessages as t } from "./messages.hr";
import {
  buildProof, confirmPlan, dayText, itemState, openCount, planItems, proofVersions, versionChips,
  type ConfirmError, type DoradaData, type PlanItem, type Proof, type ReviewError,
} from "./model";
import { examplePort, type DoradaPort } from "./port";
import styles from "./dorada.module.css";

const pad = (n: number) => String(n).padStart(2, "0");
function todayZagreb(): string {
  const w = zagrebWall(Date.now());
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}
const dateLabels = {
  field: t.dueLabel, choose: t.dateChoose, previousMonth: t.datePrevious, nextMonth: t.dateNext,
  invalid: t.invalidDate, months: [...t.months], weekdays: [...t.weekdays],
};

/**
 * NAST-4 plan of the revision after submission: the plan with its confirmed deadline, the items with their
 * evidence state (Čeka pregled, Prihvaćeno, Vraćeno na doradu), the version chips V1..V4, "Uvrsti u plan dorade",
 * "Zatraži pregled" and "Zadrži tekst". The existing "Zatraži doradu" and its banner stay in RevisionSection.
 */
export default function DoradaPlan({ documentId, port }: { documentId: string; port?: DoradaPort }) {
  const own = useMemo(() => port ?? examplePort(), [port]);
  const [data, setData] = useState<DoradaData | null>(null);
  const [due, setDue] = useState("");
  const [error, setError] = useState<ConfirmError | null>(null);
  useEffect(() => { let live = true; void own.read(documentId).then((d) => { if (live) setData(d); }); return () => { live = false; }; }, [own, documentId]);
  if (data === null) return null;
  const today = todayZagreb();
  const items = planItems(data);
  const lastVersion = data.versions;
  const confirm = async () => {
    const built = confirmPlan(data, due, today);
    if (!built.ok) return setError(built.error);
    setError(null);
    setData(await own.confirm(documentId, built.due));
  };
  return (
    <section className={`panel ${styles.plan}`} aria-labelledby="dorada-title" data-dorada="">
      <header className={styles.head}>
        <h2 id="dorada-title">{t.title}</h2>
        <p className="meta">{t.openCount(openCount(data))}</p>
        <ol className={styles.chips} aria-label={t.versionsLabel}>
          {versionChips(data.versions, lastVersion).map((c) => (
            <li key={c.version} className={styles.chip} aria-current={c.current ? "true" : undefined}>{c.label}</li>
          ))}
        </ol>
      </header>
      {items.length === 0 && <p className="note">{t.empty}</p>}
      <ul className={styles.items}>
        {items.map((item) => (
          <Item key={item.id} item={item} data={data} port={own} documentId={documentId} onData={setData} />
        ))}
      </ul>
      {data.confirmedDue !== null ? <p className={styles.confirmed} role="status">{t.confirmed(dayText(data.confirmedDue))}</p> : (
        <div className={styles.confirm}>
          <DatePicker value={due} onChange={setDue} labels={dateLabels} min={today} today={today} />
          <Button onClick={() => void confirm()}>{t.confirm}</Button>
          {error !== null && <p role="alert">{t.errors[error]}</p>}
        </div>
      )}
      <PinList data={data} port={own} documentId={documentId} onData={setData} />
      {!own.saved && <p className="meta">{t.notSaved}</p>}
    </section>
  );
}

function PinList({ data, port, documentId, onData }: { data: DoradaData; port: DoradaPort; documentId: string; onData: (d: DoradaData) => void }) {
  const rest = data.items.filter((i) => !i.inPlan);
  if (rest.length === 0) return null;
  return (
    <ul className={styles.items}>
      {rest.map((i) => (
        <li key={i.id} className={styles.item}>
          <p>{i.task}</p>
          <Button tone="quiet" size="small" onClick={() => void port.pin(documentId, i.id, true).then(onData)}>{t.pin}</Button>
        </li>
      ))}
    </ul>
  );
}

function Item({ item, data, port, documentId, onData }: { item: PlanItem; data: DoradaData; port: DoradaPort; documentId: string; onData: (d: DoradaData) => void }) {
  const state = itemState(item, data.proofs);
  const proofs = data.proofs.filter((p) => p.itemId === item.id);
  const waiting = proofs.find((p) => p.status === "pending");
  return (
    <li className={styles.item} data-state={state}>
      <div className={styles.row}>
        <p>{item.chapter !== null && <small className="meta">{item.chapter} </small>}{item.task}</p>
        <span className={styles.pill} data-state={state}>{t.states[state]}</span>
      </div>
      {proofs.map((p) => <ProofView key={p.id} proof={p} />)}
      {waiting !== undefined && <Decision proof={waiting} port={port} documentId={documentId} onData={onData} />}
      {waiting === undefined && state !== "accepted" && <Ask item={item} port={port} documentId={documentId} onData={onData} before="" />}
      <Button tone="quiet" size="small" onClick={() => void port.pin(documentId, item.id, false).then(onData)}>{t.unpin}</Button>
    </li>
  );
}

function ProofView({ proof }: { proof: Proof }) {
  return (
    <div className={styles.proof} data-status={proof.status}>
      <p className="meta">{proofVersions(proof)} {dayText(proof.day)}</p>
      {proof.kind === "keep" && <p className="note">{t.keepNote}</p>}
      <p>{proof.why}</p>
      {proof.reason !== null && <p className="note">{proof.reason}</p>}
    </div>
  );
}

function Decision({ proof, port, documentId, onData }: { proof: Proof; port: DoradaPort; documentId: string; onData: (d: DoradaData) => void }) {
  const [reason, setReason] = useState("");
  const [needed, setNeeded] = useState(false);
  const decide = (accept: boolean) => {
    if (!accept && reason.trim() === "") return setNeeded(true);
    const fallback = proof.kind === "keep" ? "Prihvaćam obrazloženje." : "Prihvaćam doradu.";
    void port.decide(documentId, proof.id, accept, reason.trim() || fallback).then(onData);
  };
  return (
    <div className={styles.decision}>
      <TextArea label={t.reasonLabel} value={reason} onChange={(e) => setReason(e.target.value)} />
      {needed && <p role="alert">{t.reasonNeeded}</p>}
      <div className={styles.acts}>
        <Button tone="quiet" onClick={() => decide(false)}>{t.giveBack}</Button>
        <Button onClick={() => decide(true)}>{proof.kind === "keep" ? t.acceptKeep : t.accept}</Button>
      </div>
    </div>
  );
}

function Ask({ item, port, documentId, onData, before }: { item: PlanItem; port: DoradaPort; documentId: string; onData: (d: DoradaData) => void; before: string }) {
  const [kind, setKind] = useState<"edit" | "keep">("edit");
  const [why, setWhy] = useState("");
  const [after, setAfter] = useState("");
  const [error, setError] = useState<ReviewError | null>(null);
  const send = () => {
    const built = buildProof({ kind, why, after, before });
    if (!built.ok) return setError(built.error);
    setError(null);
    void port.requestReview(documentId, item.id, { kind, why: built.why }).then(onData);
  };
  return (
    <div className={styles.ask}>
      <div className={styles.acts} role="group" aria-label={`${t.review}: ${item.task}`}>
        <Button tone={kind === "edit" ? "primary" : "quiet"} size="small" aria-pressed={kind === "edit"} onClick={() => setKind("edit")}>{t.edit}</Button>
        <Button tone={kind === "keep" ? "primary" : "quiet"} size="small" aria-pressed={kind === "keep"} onClick={() => setKind("keep")}>{t.keep}</Button>
      </div>
      {kind === "edit" && <TextArea label={t.afterLabel} value={after} onChange={(e) => setAfter(e.target.value)} />}
      <TextArea label={kind === "edit" ? t.editAsk : t.keepAsk} value={why} onChange={(e) => setWhy(e.target.value)} />
      {error !== null && <p role="alert">{t.errors[error]}</p>}
      <Button size="small" onClick={send}>{t.review}</Button>
    </div>
  );
}
