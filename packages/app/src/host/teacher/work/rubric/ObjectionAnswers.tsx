"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Checkbox, RouteLoading, TextArea } from "@ductura/ui";

import { LoadAlert } from "../../../states/States";
import { ObjectionItem } from "../../../student/rubric/objection/ObjectionPanel";
import { OBJECTION_MAX, sortObjections, textLength, validText } from "../../../student/rubric/objection/model";
import { objectionAnswerHr as t } from "./messages.hr";
import {
  answerObjection, readCriterionTitles, readTeacherObjections, readWorkAssignment, type AnswerOutcome, type ObjectionsList, type TeacherObjection,
} from "./objection-port";
import type { Call } from "./port";

type Draft = { text: string; corrected: boolean; busy: boolean; message: { tone: "status" | "alert"; body: string } | null };
const EMPTY: Draft = { text: "", corrected: false, busy: false, message: null };

/**
 * NF-N-PRIGOVOR-WEB: the objections of one work and the teacher's answer, in the review of the work. The assignment is
 * read from the work itself. "Ispravio sam procjenu" is offered only after a correction was published here (a new
 * publication, `correctedPublicationId`); an answer shows as recorded only from the server's answer (B-6).
 */
export function ObjectionAnswers({ documentId, call, correctedPublicationId, onSessionEnd }: {
  documentId: string; call: Call; correctedPublicationId: string | null; onSessionEnd?: () => void;
}) {
  const [list, setList] = useState<ObjectionsList | null>(null);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const sending = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const [assignmentId, setAssignmentId] = useState<string | null>(null);
  const load = useCallback(async () => {
    const work = await readWorkAssignment(call, documentId);
    if (!alive.current) return;
    if (work.kind !== "ready") {
      if (work.kind === "signedOut") onSessionEnd?.();
      setList(work);
      return;
    }
    const [result, names] = await Promise.all([readTeacherObjections(call, work.assignmentId), readCriterionTitles(call, work.assignmentId)]);
    if (!alive.current) return;
    if (result.kind === "signedOut") onSessionEnd?.();
    setAssignmentId(work.assignmentId);
    setTitles(names);
    setList(result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { setList(null); void load(); }, [load]);

  if (list === null) return <section aria-label={t.heading}><h3>{t.heading}</h3><RouteLoading label={t.loading} /></section>;
  if (list.kind !== "ready") {
    return <section aria-label={t.heading}><h3>{t.heading}</h3><div data-testid="prigovor-stanje">
      {list.kind === "unavailable" ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setList(null); void load(); } }} />
        : <p role="status">{t[list.kind]}</p>}</div></section>;
  }

  const titleOf = (id: string) => titles.get(id) ?? t.unknownCriterion;
  const mine = sortObjections(list.objections.filter((o) => o.documentId === documentId), titleOf);
  const draft = (id: string): Draft => (Object.hasOwn(drafts, id) ? drafts[id] : undefined) ?? EMPTY;
  const patch = (id: string, next: Partial<Draft>) => setDrafts((all) => ({ ...all, [id]: { ...draft(id), ...next } }));

  const send = async (o: TeacherObjection) => {
    const d = draft(o.id);
    if (assignmentId === null || sending.current.has(o.id) || !validText(d.text) || (d.corrected && correctedPublicationId === null)) return;
    sending.current.add(o.id);
    patch(o.id, { busy: true, message: null });
    const outcome: AnswerOutcome = await answerObjection(call, assignmentId, o.id,
      d.corrected && correctedPublicationId !== null ? { outcome: "corrected", text: d.text, correctedPublicationId } : { outcome: "answered", text: d.text });
    sending.current.delete(o.id);
    if (!alive.current) return;
    switch (outcome.kind) {
      case "recorded":
        setList((now) => (now?.kind === "ready" ? { kind: "ready", objections: now.objections.map((x) => (x.id === o.id ? outcome.objection : x)) } : now));
        patch(o.id, { busy: false, text: "", message: { tone: "status", body: t.recorded } });
        break;
      case "conflict": patch(o.id, { busy: false, message: { tone: "alert", body: t.conflict } }); void load(); break;
      case "invalid": patch(o.id, { busy: false, message: { tone: "alert", body: t.invalid } }); break;
      case "signedOut": patch(o.id, { busy: false, message: { tone: "alert", body: t.signedOut } }); onSessionEnd?.(); break;
      case "forbidden": case "notFound": setList({ kind: outcome.kind }); break;
      case "unconfirmed": patch(o.id, { busy: false, message: { tone: "alert", body: t.unconfirmed } }); break;
      default: patch(o.id, { busy: false, message: { tone: "alert", body: t.failed } });
    }
  };

  return <section aria-label={t.heading} data-testid="prigovori-rad">
    <h3>{t.heading}</h3>
    <p>{t.lead}</p>
    {mine.length === 0 ? <p data-testid="prigovor-nema">{t.none}</p> : <div>{mine.map((o) => {
      const d = draft(o.id);
      return <div key={o.id}>
        <ul><ObjectionItem o={o} criterion={o.criterionId === null ? t.wholeAssessment : titleOf(o.criterionId)} /></ul>
        {o.state === "received" && <div data-testid="prigovor-odgovor">
          <TextArea label={t.answerLabel} hint={t.answerHint(OBJECTION_MAX)} rows={3} value={d.text} disabled={d.busy}
            onChange={(e) => patch(o.id, { text: e.target.value, message: null })} />
          {textLength(d.text) > OBJECTION_MAX && <LoadAlert body={t.invalid} />}
          <Checkbox label={t.corrected} checked={d.corrected && correctedPublicationId !== null} disabled={d.busy || correctedPublicationId === null}
            onChange={(e) => patch(o.id, { corrected: e.target.checked })} />
          <p className="note">{correctedPublicationId === null ? t.correctedHint : t.correctedReady}</p>
          <Button type="button" busy={d.busy} disabled={d.busy || !validText(d.text)} onClick={() => void send(o)}>{t.send}</Button>
        </div>}
        {d.busy && <p role="status">{t.sending}</p>}
        {d.message !== null && (d.message.tone === "status" ? <p role="status" data-testid="prigovor-poruka">{d.message.body}</p> : <LoadAlert body={d.message.body} />)}
      </div>;
    })}</div>}
  </section>;
}
