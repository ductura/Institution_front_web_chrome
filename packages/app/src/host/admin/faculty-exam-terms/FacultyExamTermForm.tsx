"use client";

import { Button, Dialog, Notice, Select, TextField } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { rangeText, dayText } from "../../editor/left/faculty-exam-terms";
import {
  EMPTY_DRAFT, KINDS, KIND_LABEL, MESSAGES_HR as t, readAdminTerms, saveTerm, validateDraft, withdrawTerm,
  type AdminList, type Problem, type TermDraft, type TermsCall,
} from "./model";
import styles from "./terms.module.css";

const realCall = () => createApi() as unknown as TermsCall;

/** The entry form (with end and kind) and the list of the standing periods, each withdrawable. */
export function FacultyExamTermForm({ call = realCall, dialog = false }: { call?: () => TermsCall; dialog?: boolean }) {
  const [list, setList] = useState<AdminList | null>(null);
  const [draft, setDraft] = useState<TermDraft>(EMPTY_DRAFT);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [saying, setSaying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const reload = useCallback(() => readAdminTerms(call()).then(setList), [call]);
  useEffect(() => { void reload(); }, [reload]);
  // The value is read at once: a React event's currentTarget is gone when the updater runs.
  const set = (key: keyof TermDraft) => (e: { currentTarget: { value: string } }) => { const value = e.currentTarget.value; setDraft((d) => ({ ...d, [key]: value })); };
  const err = (p: Problem) => (problems.includes(p) ? t.problems[p] : undefined);

  const submit = async () => {
    const checked = validateDraft(draft);
    if (!checked.ok) { setProblems(checked.problems); setSaying(null); return; }
    setProblems([]); setBusy(true);
    const out = await saveTerm(call(), checked.body);
    setBusy(false);
    if (out.kind === "saved") { setDraft(EMPTY_DRAFT); setAdding(false); setSaying(t.saved); await reload(); return; }
    setSaying(out.kind === "unavailable" ? t.unavailable : out.status === 409 ? t.conflict : out.status === 422 ? t.rejected : out.status === 403 ? t.forbidden : t.signedOut);
  };
  const withdraw = async (id: string) => {
    setBusy(true);
    const ok = await withdrawTerm(call(), id);
    setBusy(false);
    setSaying(ok ? null : t.withdrawFailed);
    if (ok) await reload();
  };

  return (
    <div data-faculty-exam-term-form="" className={dialog ? styles.form : undefined}>
      <p>{t.lead}</p>
      {list === null ? <p>…</p> : list.kind !== "ready" ? <Notice tone="warn">{list.kind === "denied" ? t.forbidden : list.kind === "signedOut" ? t.signedOut : t.unavailable}</Notice> : list.terms.length === 0 ? <p>{t.empty}</p> : (
        <ul className={dialog ? styles.rows : undefined}>
          {list.terms.map((x) => (
            <li key={x.termId} className={dialog ? styles.row : undefined}>
              {/* No "·" in the interface (DIZ-POPR-TEKST): the name, then the dates and kind after commas. */}
              {x.name}, {x.endsOn === null ? `${dayText(x.startsOn, "hr")}; ${t.unknownEnd}` : rangeText(x.startsOn, x.endsOn, "hr")}
              {x.kind !== null && <>, {KIND_LABEL.hr[x.kind]}</>}
              {x.parentTermId !== null && <>, pisani termin</>}
              {" "}<Button tone="quiet" disabled={busy} aria-label={`${t.withdraw}: ${x.name}`} onClick={() => void withdraw(x.termId)}>{t.withdraw}</Button>
            </li>
          ))}
        </ul>
      )}
      {dialog ? (
        <>
          <Button onClick={() => { setSaying(null); setProblems([]); setAdding(true); }}>{t.add}</Button>
          <Dialog open={adding} title={t.add} dismissible={!busy} error={saying ?? undefined} onClose={() => setAdding(false)}
            actions={<>
              <Button tone="secondary" onClick={() => { if (!busy) setAdding(false); }} aria-disabled={busy || undefined}>{t.cancel}</Button>
              <Button busy={busy} onClick={() => void submit()}>{t.add}</Button>
            </>}>
            <div className={styles.fields}>
      <TextField label={t.name} value={draft.name} maxLength={120} onChange={set("name")} error={err("name")} />
      <TextField label={t.startsOn} type="date" value={draft.startsOn} onChange={set("startsOn")} error={err("startsOn")} />
      <TextField label={t.endsOn} type="date" value={draft.endsOn} onChange={set("endsOn")} error={err("endsOn") ?? err("order")} />
      <Select label={t.kind} placeholder={t.kindPlaceholder} value={draft.kind} onChange={set("kind")} error={err("kind")} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL.hr[k] }))} />
      <TextField label={t.sourceUrl} type="url" value={draft.sourceUrl} maxLength={2048} onChange={set("sourceUrl")} error={err("sourceUrl")} />
      <TextField label={t.scopeNote} value={draft.scopeNote} maxLength={500} onChange={set("scopeNote")} error={err("scopeNote")} />
            </div>
          </Dialog>
        </>
      ) : (
        <>
      <TextField label={t.name} value={draft.name} maxLength={120} onChange={set("name")} error={err("name")} />
      <TextField label={t.startsOn} type="date" value={draft.startsOn} onChange={set("startsOn")} error={err("startsOn")} />
      <TextField label={t.endsOn} type="date" value={draft.endsOn} onChange={set("endsOn")} error={err("endsOn") ?? err("order")} />
      <Select label={t.kind} placeholder={t.kindPlaceholder} value={draft.kind} onChange={set("kind")} error={err("kind")} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL.hr[k] }))} />
      <TextField label={t.sourceUrl} type="url" value={draft.sourceUrl} maxLength={2048} onChange={set("sourceUrl")} error={err("sourceUrl")} />
      <TextField label={t.scopeNote} value={draft.scopeNote} maxLength={500} onChange={set("scopeNote")} error={err("scopeNote")} />
          <Button disabled={busy} onClick={() => void submit()}>{t.add}</Button>
        </>
      )}
      {saying !== null && <p role="status">{saying}</p>}
    </div>
  );
}
