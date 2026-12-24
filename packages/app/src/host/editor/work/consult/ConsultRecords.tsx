"use client";

// WEB-2122 (prototype mentor2, "Zapisnik"): consultation records both sides read. The teacher adds a
// record; everyone, the collaborator included, may add a note to one. The student owner answers a
// record once with "Potvrđujem" or "Imam primjedbu" (owner decision 4. 12. 2026., replaces NF6-MK4);
// teacher and collaborator only read that answer.
import { useCallback, useEffect, useRef, useState } from "react";

import {
  addConsultationNote, answerConsultationRecord, readConsultationList, saveConsultation, withConfirmation,
  type ConsultationAnswer, type ConsultationRow,
} from "../../../../../../../src/client/consultation-records";

import { OglNote, OglScope, oglStyles as ogl } from "@/components/editor/ogl-dialog/parts";

import { zagrebDay } from "../../left/left-model";
import rows from "./ConsultRecords.module.css";
import { canWriteRecords, dateText, type Role } from "./consult-model";
import { consultHr } from "./messages.hr";

const t = consultHr.records;
type Load = { kind: "loading" } | { kind: "ready"; records: readonly ConsultationRow[] } | { kind: "unavailable" };

function answerLine(a: ConsultationAnswer, mine: boolean): string {
  // The calendar day in Europe/Zagreb, as everywhere else on the page (not the UTC day of the instant).
  const date = dateText(zagrebDay(a.answeredAt) ?? a.answeredAt.slice(0, 10));
  if (a.state === "confirmed") return (mine ? t.confirmedMine : t.confirmedLine).replace("{date}", date);
  return (mine ? t.objectedMine : t.objectedLine).replace("{date}", date).replace("{text}", a.objection ?? "");
}

export function ConsultRecords({ documentId, role, revision }: { documentId: string; role: Role; revision: number }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [form, setForm] = useState<{ open: boolean; heldOn: string; topic: string; agreement: string; busy: boolean; error: string | null }>({ open: false, heldOn: "", topic: "", agreement: "", busy: false, error: null });
  const [notes, setNotes] = useState<Record<string, { draft: string; busy: boolean; error: string | null }>>({});
  const [asks, setAsks] = useState<Record<string, { objecting: boolean; draft: string; busy: boolean; error: string | null }>>({});
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const read = useCallback(async () => {
    setLoad({ kind: "loading" });
    const answer = await readConsultationList(documentId);
    if (alive.current) setLoad(answer.kind === "ready" ? { kind: "ready", records: answer.records } : { kind: "unavailable" });
  }, [documentId]);
  useEffect(() => { void read(); }, [read]);

  const saveRecord = async () => {
    const heldOn = form.heldOn, topic = form.topic.trim(), agreement = form.agreement.trim();
    if (!heldOn || !topic || !agreement) { setForm((f) => ({ ...f, error: t.needAll })); return; }
    setForm((f) => ({ ...f, busy: true, error: null }));
    const saved = await saveConsultation(documentId, { heldOn, revision, topic, agreement });
    if (!alive.current) return;
    if (saved === null) { setForm((f) => ({ ...f, busy: false, error: t.failed })); return; }
    setLoad((l) => (l.kind === "ready" ? { kind: "ready", records: [withConfirmation(saved), ...l.records] } : l));
    setForm({ open: false, heldOn: "", topic: "", agreement: "", busy: false, error: null });
  };

  const saveNote = async (record: ConsultationRow) => {
    const draft = (notes[record.id]?.draft ?? "").trim();
    if (!draft) return;
    setNotes((all) => ({ ...all, [record.id]: { draft, busy: true, error: null } }));
    const saved = await addConsultationNote(documentId, record.id, draft);
    if (!alive.current) return;
    if (saved === null) { setNotes((all) => ({ ...all, [record.id]: { draft, busy: false, error: t.failed } })); return; }
    setLoad((l) => (l.kind === "ready" ? { kind: "ready", records: l.records.map((r) => (r.id === record.id ? { ...r, additions: [...r.additions, saved] } : r)) } : l));
    setNotes((all) => ({ ...all, [record.id]: { draft: "", busy: false, error: null } }));
  };

  const answer = async (record: ConsultationRow, body: { state: "confirmed" } | { state: "objected"; objection: string }) => {
    const current = asks[record.id] ?? { objecting: false, draft: "", busy: false, error: null };
    if (body.state === "objected" && (body.objection === "" || body.objection.length > 2000)) {
      setAsks((all) => ({ ...all, [record.id]: { ...current, error: t.objectionNeeded } }));
      return;
    }
    setAsks((all) => ({ ...all, [record.id]: { ...current, busy: true, error: null } }));
    const result = await answerConsultationRecord(documentId, record.id, body);
    if (!alive.current) return;
    if (result.kind === "answered") {
      setLoad((l) => (l.kind === "ready" ? { kind: "ready", records: l.records.map((x) => (x.id === record.id ? { ...x, confirmation: result.answer } : x)) } : l));
      setAsks((all) => ({ ...all, [record.id]: { ...current, busy: false, error: null } }));
    } else if (result.kind === "already-answered") {
      // Someone answered first (another tab): show what the record holds now.
      const fresh = await readConsultationList(documentId);
      if (!alive.current) return;
      if (fresh.kind === "ready") setLoad({ kind: "ready", records: fresh.records });
      setAsks((all) => ({ ...all, [record.id]: { ...current, busy: false, error: fresh.kind === "ready" ? null : t.answerFailed } }));
    } else if (result.kind === "hidden") {
      setHidden((s) => new Set(s).add(record.id));
      setAsks((all) => ({ ...all, [record.id]: { ...current, busy: false, error: null } }));
    } else {
      setAsks((all) => ({ ...all, [record.id]: { ...current, busy: false, error: t.answerFailed } }));
    }
  };

  if (load.kind === "loading") return <p role="status" className={ogl.note}><OglScope />{t.loading}</p>;
  if (load.kind === "unavailable") {
    return <div><OglScope /><p role="alert" className={ogl.error}>{t.unavailable}</p><button type="button" className={ogl.soft} onClick={() => void read()}>{consultHr.slots.retry}</button></div>;
  }
  const writer = canWriteRecords(role);
  return (
    <section aria-label={t.title}>
      <OglScope />
      <OglNote>{t.agreementHint}</OglNote>
      {load.records.length === 0 ? <p className={ogl.empty}>{writer ? t.emptyTeacher : t.empty}</p> : null}
      <ul className={rows.list}>
        {load.records.map((r) => {
          const note = notes[r.id] ?? { draft: "", busy: false, error: null };
          const ask = asks[r.id] ?? { objecting: false, draft: "", busy: false, error: null };
          return (
            <li key={r.id} className={rows.record}>
              <b>{t.held.replace("{date}", dateText(r.heldOn))}</b>
              <p>{t.topic.replace("{topic}", r.topic)}</p>
              <p>{t.agreement.replace("{text}", r.agreement)}</p>
              {r.additions.length > 0 ? <ul className={rows.additions} aria-label={t.additions}>{r.additions.map((a) => <li key={a.id}>{a.text}</li>)}</ul> : null}
              <label className={ogl.field}><span>{t.noteLabel}</span>
                <textarea value={note.draft} disabled={note.busy} onChange={(e) => setNotes((all) => ({ ...all, [r.id]: { ...note, draft: e.target.value } }))} />
              </label>
              <button type="button" className={ogl.soft} disabled={note.busy || note.draft.trim() === ""} onClick={() => void saveNote(r)}>{t.noteAdd}</button>
              {r.confirmation ? (
                <p>{answerLine(r.confirmation, role === "student")}</p>
              ) : role === "student" && !hidden.has(r.id) ? (
                <div>
                  {ask.objecting ? (
                    <>
                      <label className={ogl.field}><span>{t.objectionLabel}</span>
                        <textarea maxLength={2000} value={ask.draft} disabled={ask.busy} onChange={(e) => setAsks((all) => ({ ...all, [r.id]: { ...ask, draft: e.target.value } }))} />
                      </label>
                      <div className={rows.acts}>
                        <button type="button" className={ogl.primary} disabled={ask.busy} onClick={() => void answer(r, { state: "objected", objection: ask.draft.trim() })}>{t.objectionSend}</button>
                        <button type="button" className={ogl.quiet} disabled={ask.busy} onClick={() => setAsks((all) => ({ ...all, [r.id]: { ...ask, objecting: false, error: null } }))}>{consultHr.slots.cancel}</button>
                      </div>
                    </>
                  ) : (
                    <div className={rows.acts}>
                      <button type="button" className={ogl.primary} disabled={ask.busy} onClick={() => void answer(r, { state: "confirmed" })}>{t.confirm}</button>
                      <button type="button" className={ogl.soft} disabled={ask.busy} onClick={() => setAsks((all) => ({ ...all, [r.id]: { ...ask, objecting: true, error: null } }))}>{t.object}</button>
                    </div>
                  )}
                  {ask.error ? <p role="alert" className={ogl.error}>{ask.error}</p> : null}
                </div>
              ) : null}
              {note.error ? <p role="alert" className={ogl.error}>{note.error}</p> : null}
            </li>
          );
        })}
      </ul>
      {writer ? (
        form.open ? (
          <div className={rows.form}>
            <label className={ogl.field}><span>{t.heldLabel}</span><input type="date" value={form.heldOn} disabled={form.busy} onChange={(e) => setForm((f) => ({ ...f, heldOn: e.target.value }))} /></label>
            <label className={ogl.field}><span>{t.topicLabel}</span><input value={form.topic} disabled={form.busy} onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))} /></label>
            <label className={ogl.field}><span>{t.agreementLabel}</span><textarea value={form.agreement} disabled={form.busy} onChange={(e) => setForm((f) => ({ ...f, agreement: e.target.value }))} /></label>
            <div className={rows.acts}>
              <button type="button" className={ogl.primary} disabled={form.busy} onClick={() => void saveRecord()}>{form.busy ? consultHr.slots.sending : t.save}</button>
              <button type="button" className={ogl.quiet} disabled={form.busy} onClick={() => setForm((f) => ({ ...f, open: false, error: null }))}>{consultHr.slots.cancel}</button>
            </div>
            {form.error ? <p role="alert" className={ogl.error}>{form.error}</p> : null}
          </div>
        ) : <button type="button" className={ogl.soft} onClick={() => setForm((f) => ({ ...f, open: true }))}>{t.add}</button>
      ) : null}
    </section>
  );
}
