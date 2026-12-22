"use client";

import { Button, Checkbox, OptionGroup, TextArea, TextField } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { LoadAlert } from "../../../states/States";
import { workGradeHr as t } from "./messages.hr";
import { readWorkGrade, saveWorkGrade, type Call, type GradeRead } from "../../../shared/work-grade/work-grade-port";
import { buildPut, formOf, GRADE_VALUES, historyOf, isGradeValue, REASON_MAX, type FormState, type GradeEntry } from "../../../shared/work-grade/work-grade-model";

type Ready = Extract<GradeRead, { kind: "ready" }>;

const line = (e: GradeEntry): string => {
  const parts = [t.gradeNames[e.grade] ?? e.grade];
  if (e.points) parts.push(t.points(e.points.value, e.points.max));
  if (e.previousGrade !== null) parts.push(t.from(t.gradeNames[e.previousGrade] ?? e.previousGrade));
  parts.push(e.published ? t.published : t.unpublished);
  return parts.join(", ");
};

/**
 * The teacher's working grade on one work and its history (NF-N-OCJENA-WEB). The grade is not official and not final;
 * the state changes only after the server confirmed. No average, no order by grade.
 */
export function WorkGrade({ documentId, call, onSessionEnd }: { documentId: string; call: Call; onSessionEnd?: () => void }) {
  const [read, setRead] = useState<GradeRead | null>(null);
  const [form, setForm] = useState<FormState>(formOf(null));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const alive = useRef(true);
  const sending = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const load = useCallback(async () => {
    setRead(null);
    const result = await readWorkGrade(call, documentId);
    if (!alive.current) return;
    if (result.kind === "ready") { setForm(formOf(result.current)); setMessage(null); }
    if (result.kind === "signedOut") onSessionEnd?.();
    setRead(result);
  }, [call, documentId, onSessionEnd]);
  useEffect(() => { void load(); }, [load]);

  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (read.kind === "notFound") return <LoadAlert body={t.notFound} />;
  if (read.kind === "unavailable") {
    return <section aria-label={t.heading}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void load() }} /></section>;
  }
  const state: Ready = read;

  const save = async () => {
    const built = buildPut(form, state.current);
    if (!built.ok) {
      setMessage({ ok: false, text: built.error === "reasonTooLong" ? t.errors.reasonTooLong(REASON_MAX) : t.errors[built.error] });
      return;
    }
    if (sending.current) return;
    sending.current = true;
    setBusy(true); setMessage(null);
    const result = await saveWorkGrade(call, documentId, built.body);
    sending.current = false;
    if (!alive.current) return;
    setBusy(false);
    if (result.kind === "saved") {
      setRead({ kind: "ready", current: result.current, shown: result.shown, history: result.history });
      setForm(formOf(result.current));
      setMessage({ ok: true, text: t.saved });
      return;
    }
    if (result.kind === "signedOut") onSessionEnd?.();
    setMessage({ ok: false, text: result.kind === "signedOut" ? t.signedOut : result.kind === "conflict" ? t.conflict : result.kind === "invalid" ? t.invalid : result.kind === "gone" ? t.notFound : t.failed });
  };

  const history = historyOf(state.history);
  return (
    <section aria-label={t.heading}>
      <h2>{t.heading}</h2>
      <p>{t.note}</p>
      <p role="status">{state.shown ? line(state.shown) : t.none}</p>
      <OptionGroup legend={t.gradeLegend} name={`work-grade-${documentId}`} disabled={busy}
        value={form.grade ?? ""} options={GRADE_VALUES.map((v) => ({ value: v, label: t.gradeNames[v] ?? v }))}
        onChange={(v) => { if (isGradeValue(v)) { setForm({ ...form, grade: v }); setMessage(null); } }} />
      <TextField label={t.pointsValue} hint={t.pointsHint} inputMode="decimal" value={form.pointsValue} disabled={busy}
        onChange={(e) => { setForm({ ...form, pointsValue: e.target.value }); setMessage(null); }} />
      <TextField label={t.pointsMax} inputMode="decimal" value={form.pointsMax} disabled={busy}
        onChange={(e) => { setForm({ ...form, pointsMax: e.target.value }); setMessage(null); }} />
      <TextArea label={t.reasonLabel} hint={t.reasonHint} rows={2} maxLength={REASON_MAX} value={form.reason} disabled={busy}
        onChange={(e) => { setForm({ ...form, reason: e.target.value }); setMessage(null); }} />
      <Checkbox label={t.publish} hint={t.publishHint} checked={form.publish} disabled={busy}
        onChange={(e) => { setForm({ ...form, publish: e.target.checked }); setMessage(null); }} />
      <Button type="button" disabled={busy} onClick={() => void save()}>{t.save}</Button>
      {message !== null && (message.ok ? <p role="status" aria-live="polite">{message.text}</p> : <LoadAlert body={message.text} />)}
      <h3>{t.historyHeading}</h3>
      {history.length === 0 ? <p>{t.historyEmpty}</p> : (
        <ul>
          {history.map((e) => (
            <li key={e.id}>
              <time dateTime={e.recordedAt}>{e.recordedAt.slice(0, 10)}</time>{" "}{line(e)}
              {e.reason !== null && <p>{t.reasonIs(e.reason)}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
