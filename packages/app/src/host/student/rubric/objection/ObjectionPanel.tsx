"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, RouteLoading, Select, TextArea } from "@ductura/ui";
import type { createApi } from "@/client/api";

import { LoadAlert } from "../../../states/States";
import { objectionHr as t } from "./messages.hr";
import {
  fileObjection, OBJECTION_MAX, readObjections, sortObjections, textLength, validText,
  type FileOutcome, type Objection, type ObjectionWindow, type ObjectionsRead,
} from "./model";

type Api = ReturnType<typeof createApi>;
export type CriterionChoice = { readonly id: string; readonly title: string };

const when = (iso: string) => new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zagreb" }).format(new Date(iso));
const day = (iso: string) => new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zagreb" }).format(new Date(iso));

/** The state of one objection, always in words (never colour alone), with the teacher's answer once it exists. */
export function ObjectionItem({ o, criterion }: { o: Objection; criterion: string }) {
  return <li data-testid="objection-item">
    <strong>{criterion}</strong>
    <p style={{ whiteSpace: "pre-wrap" }}>{o.text}</p>
    <p data-testid="objection-state">{`${t.stateLabel}: ${t.states[o.state]}.`}</p>
    <p>{t.filedOn(day(o.createdAt))}</p>
    {o.answer !== null && o.answeredAt !== null && <div data-testid="objection-answer">
      <h5>{t.answerHeading}</h5>
      <p style={{ whiteSpace: "pre-wrap" }}>{o.answer}</p>
      <p>{t.answeredOn(day(o.answeredAt))}</p>
      {o.state === "corrected" && <p>{t.correctedNote}</p>}
    </div>}
  </li>;
}

/**
 * The student's objection to the published assessment: the period and its state, the filed objections and, while the
 * period is open, the form. After the period the button is replaced by the explanation. A new objection appears only
 * from the server's answer (B-6). 401 ends the session through `onSignedOut`.
 */
export function ObjectionPanel({ documentId, call, criteria, onSignedOut }: {
  documentId: string; call: Api; criteria: readonly CriterionChoice[]; onSignedOut?: () => void;
}) {
  const [read, setRead] = useState<ObjectionsRead | null>(null);
  const [closedNow, setClosedNow] = useState(false);
  const [text, setText] = useState("");
  const [criterionId, setCriterionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "status" | "alert"; body: string } | null>(null);
  const sending = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    const result = await readObjections(call, documentId);
    if (!alive.current) return;
    if (result.kind === "signedOut") onSignedOut?.();
    setRead(result);
  }, [call, documentId, onSignedOut]);
  useEffect(() => { setRead(null); setClosedNow(false); void load(); }, [load]);

  if (read === null) return <section aria-label={t.heading}><h4>{t.heading}</h4><RouteLoading label={t.loading} /></section>;
  if (read.kind === "signedOut") return null;
  if (read.kind === "unavailable" || read.kind === "notFound") {
    return <section aria-label={t.heading}><h4>{t.heading}</h4><div data-testid="objection-state">
      {read.kind === "notFound" ? <p role="status">{t.gone}</p>
        : <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setRead(null); void load(); } }} />}</div></section>;
  }

  const win: ObjectionWindow | null = read.window;
  const open = win !== null && win.open && !closedNow;
  const titleOf = (id: string) => criteria.find((c) => c.id === id)?.title ?? t.unknownCriterion;
  const labelOf = (o: Objection) => (o.criterionId === null ? t.wholeAssessment : titleOf(o.criterionId));
  const rows = sortObjections(read.objections, titleOf);
  const tooLong = textLength(text) > OBJECTION_MAX;

  const send = async () => {
    if (win === null || sending.current || !validText(text)) return;
    sending.current = true;
    setBusy(true);
    setMessage(null);
    const outcome: FileOutcome = await fileObjection(call, documentId, { publicationId: win.publicationId, criterionId: criterionId === "" ? null : criterionId, text });
    sending.current = false;
    if (!alive.current) return;
    setBusy(false);
    switch (outcome.kind) {
      case "filed":
        setRead({ ...read, objections: [...read.objections, outcome.objection] });
        setText(""); setCriterionId("");
        setMessage({ tone: "status", body: t.filed });
        break;
      case "closed": setClosedNow(true); setMessage(null); break;
      case "conflict": setMessage({ tone: "alert", body: t.conflict }); void load(); break;
      case "invalid": setMessage({ tone: "alert", body: t.invalid }); break;
      case "signedOut": onSignedOut?.(); setMessage({ tone: "alert", body: t.signedOut }); break;
      case "notFound": setRead({ kind: "notFound" }); break;
      default: setMessage({ tone: "alert", body: t.failed });
    }
  };

  return <section aria-label={t.heading} data-testid="objection-panel">
    <h4>{t.heading}</h4>
    <p>{t.lead}</p>
    {win !== null && (open
      ? <p data-testid="objection-window">{t.openUntil(when(win.openUntil))}</p>
      : <p data-testid="objection-closed">{closedNow ? t.closedNow : t.closed(when(win.openUntil))}</p>)}
    {rows.length === 0 ? <p data-testid="objection-none">{t.none}</p> : <>
      <h5>{t.listHeading}</h5>
      <ul data-testid="objection-list">{rows.map((o) => <ObjectionItem key={o.id} o={o} criterion={labelOf(o)} />)}</ul></>}
    {open && <form onSubmit={(e) => { e.preventDefault(); void send(); }} data-testid="objection-form">
      <Select label={t.fieldCriterion} value={criterionId} disabled={busy} onChange={(e) => setCriterionId(e.target.value)}
        options={[{ value: "", label: t.wholeAssessment }, ...criteria.map((c) => ({ value: c.id, label: c.title }))]} />
      <TextArea label={t.fieldText} hint={t.fieldHint(OBJECTION_MAX)} rows={4} value={text} disabled={busy}
        onChange={(e) => { setText(e.target.value); setMessage(null); }} />
      {tooLong && <LoadAlert body={t.tooLong(OBJECTION_MAX)} />}
      <Button type="submit" busy={busy} disabled={busy || !validText(text)}>{t.file}</Button>
    </form>}
    {busy && <p role="status">{t.filing}</p>}
    {message !== null && (message.tone === "status" ? <p role="status" data-testid="objection-message">{message.body}</p>
      : <LoadAlert body={message.body} />)}
  </section>;
}
