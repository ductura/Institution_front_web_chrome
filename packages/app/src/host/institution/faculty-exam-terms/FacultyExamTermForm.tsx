"use client";

import { Button, Notice, Select, TextField } from "@ductura/ui";
import { useState } from "react";

import { createApi } from "@/client/api";

import { rangeText, dayText } from "../../editor/left/faculty-exam-terms";
import { useActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import type { Refusal } from "../../shared/actions/write-outcome";
import {
  EMPTY_DRAFT, KINDS, KIND_LABEL, MESSAGES_HR as t, readAdminTerms, saveTerm, validateDraft, withdrawTerm,
  type AdminTerm, type Problem, type TermDraft, type TermsCall,
} from "./model";
import styles from "./terms.module.css";

const realCall = (): TermsCall => createApi();
const saveRefused = ({ status }: Refusal) => (status === 409 ? t.conflict : status === 422 ? t.rejected : undefined);
const withdrawRefused = ({ status }: Refusal) => (status === 404 ? t.withdrawGone : undefined);

/** The entry form (with end and kind) and the list of the standing periods, each withdrawable. */
export function FacultyExamTermForm({ call = realCall, dialog = false }: { call?: () => TermsCall; dialog?: boolean }) {
  const actions = useActionList(() => readAdminTerms(call()));
  const { list, busy, refreshing, refresh } = actions;
  const [draft, setDraft] = useState<TermDraft>(EMPTY_DRAFT);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<AdminTerm | null>(null);
  // Withdrawn here, or already gone: until the list is read again its old row offers nothing.
  const [settled, setSettled] = useState<readonly string[]>([]);
  // The value is read at once: a React event's currentTarget is gone when the updater runs.
  const set = (key: keyof TermDraft) => (e: { currentTarget: { value: string } }) => { const value = e.currentTarget.value; setDraft((d) => ({ ...d, [key]: value })); };
  const err = (p: Problem) => (problems.includes(p) ? t.problems[p] : undefined);

  const submit = async () => {
    const checked = validateDraft(draft);
    setProblems(checked.ok ? [] : checked.problems);
    if (!checked.ok) { actions.clear(); return null; }
    const out = await actions.act(() => saveTerm(call(), checked.body), { done: t.saved, unconfirmed: t.saveUnconfirmed, refused: saveRefused });
    if (out?.kind === "done") setDraft(EMPTY_DRAFT);
    return out;
  };
  const withdraw = async () => {
    if (leaving === null) return null;
    const { termId, name } = leaving;
    const out = await actions.act(() => withdrawTerm(call(), termId), { done: t.withdrawn(name), unconfirmed: t.withdrawUnconfirmed(name), refused: withdrawRefused });
    const gone = out?.kind === "refused" && out.status === 404;
    if (gone || out?.kind === "done") setSettled((ids) => [...ids, termId]);
    // Nothing is left to retry, so the answer belongs beside the refreshed list and not in the dialog.
    if (gone) { setLeaving(null); return null; }
    return out;
  };

  // A saved period clears the form, so nothing may be typed into it while the save is on its way.
  const fields = (
    <>
      <TextField label={t.name} value={draft.name} maxLength={120} disabled={busy} onChange={set("name")} error={err("name")} />
      <TextField label={t.startsOn} type="date" value={draft.startsOn} disabled={busy} onChange={set("startsOn")} error={err("startsOn")} />
      <TextField label={t.endsOn} type="date" value={draft.endsOn} disabled={busy} onChange={set("endsOn")} error={err("endsOn") ?? err("order")} />
      <Select label={t.kind} placeholder={t.kindPlaceholder} value={draft.kind} disabled={busy} onChange={set("kind")} error={err("kind")} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL.hr[k] }))} />
      <TextField label={t.sourceUrl} type="url" value={draft.sourceUrl} maxLength={2048} disabled={busy} onChange={set("sourceUrl")} error={err("sourceUrl")} />
      <TextField label={t.scopeNote} value={draft.scopeNote} maxLength={500} disabled={busy} onChange={set("scopeNote")} error={err("scopeNote")} />
    </>
  );

  return (
    <div data-faculty-exam-term-form="" className={dialog ? styles.form : undefined}>
      <p>{t.lead}</p>
      <div className={styles.outcome}><ActionResult actions={actions} hold={adding || leaving !== null} /></div>
      {list.kind === "unavailable" && (
        <>
          <Notice tone="warn">{t.listUnavailable}</Notice>
          <Button tone="secondary" onClick={() => void refresh()}>{t.retry}</Button>
        </>
      )}
      {list.kind === "loading" && <p>…</p>}
      {(list.kind === "denied" || list.kind === "signedOut") && <Notice tone="warn">{list.kind === "denied" ? t.forbidden : t.signedOut}</Notice>}
      {list.kind === "ok" && (list.value.length === 0 ? <p>{t.empty}</p> : (
        <ul className={dialog ? styles.rows : undefined}>
          {list.value.map((x) => (
            <li key={x.termId} className={dialog ? styles.row : undefined}>
              {/* No "·" in the interface (DIZ-POPR-TEKST): the name, then the dates and kind after commas. */}
              {x.name}, {x.endsOn === null ? `${dayText(x.startsOn, "hr")}; ${t.unknownEnd}` : rangeText(x.startsOn, x.endsOn, "hr")}
              {x.kind !== null && <>, {KIND_LABEL.hr[x.kind]}</>}
              {x.parentTermId !== null && <>, pisani termin</>}
              {!(settled.includes(x.termId) && (list.stale || refreshing)) && <>{" "}<Button tone="quiet" disabled={busy} aria-label={`${t.withdraw}: ${x.name}`} onClick={() => { actions.clear(); setLeaving(x); }}>{t.withdraw}</Button></>}
            </li>
          ))}
        </ul>
      ))}
      {dialog ? (
        <>
          <Button onClick={() => { actions.clear(); setProblems([]); setAdding(true); }}>{t.add}</Button>
          <ConfirmAction actions={actions} open={adding} title={t.add} confirmLabel={t.add} onConfirm={submit} refused={saveRefused} onClose={() => setAdding(false)}>
            <div className={styles.fields}>{fields}</div>
          </ConfirmAction>
        </>
      ) : (
        <div className={styles.fields}>
          {fields}
          <Button busy={busy} onClick={() => void submit()}>{t.add}</Button>
        </div>
      )}
      <ConfirmAction actions={actions} open={leaving !== null} title={t.withdrawTitle} confirmLabel={t.withdrawConfirm} cancelLabel={t.withdrawCancel} onConfirm={withdraw} onClose={() => setLeaving(null)}>
        <p>{leaving === null ? "" : t.withdrawBody(leaving.name)}</p>
      </ConfirmAction>
    </div>
  );
}
