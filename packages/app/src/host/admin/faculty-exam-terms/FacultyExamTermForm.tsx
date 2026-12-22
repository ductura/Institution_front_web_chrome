"use client";

import { Button, Dialog, Notice, Select, TextField } from "@ductura/ui";
import { useCallback, useState } from "react";

import { createApi } from "@/client/api";

import { rangeText, dayText } from "../../editor/left/faculty-exam-terms";
import { Outcome, type Said } from "../../shared/outcome/Outcome";
import { useKeptRead } from "../../shared/outcome/use-kept-read";
import {
  EMPTY_DRAFT, KINDS, KIND_LABEL, MESSAGES_HR as t, readAdminTerms, saveTerm, validateDraft, withdrawTerm,
  type AdminTerm, type Problem, type TermDraft, type TermsCall,
} from "./model";
import styles from "./terms.module.css";

const realCall = (): TermsCall => createApi();

/** The entry form (with end and kind) and the list of the standing periods, each withdrawable. */
export function FacultyExamTermForm({ call = realCall, dialog = false }: { call?: () => TermsCall; dialog?: boolean }) {
  const load = useCallback(() => readAdminTerms(call()), [call]);
  const { read: list, rereadFailed, reload, settle, isSettled } = useKeptRead(load);
  const [draft, setDraft] = useState<TermDraft>(EMPTY_DRAFT);
  const [problems, setProblems] = useState<Problem[]>([]);
  // `outcome` stands on the page; `failure` belongs to the dialog that is open and keeps the entry there.
  const [outcome, setOutcome] = useState<Said | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState<AdminTerm | null>(null);
  // The value is read at once: a React event's currentTarget is gone when the updater runs.
  const set = (key: keyof TermDraft) => (e: { currentTarget: { value: string } }) => { const value = e.currentTarget.value; setDraft((d) => ({ ...d, [key]: value })); };
  const err = (p: Problem) => (problems.includes(p) ? t.problems[p] : undefined);

  const submit = async () => {
    const checked = validateDraft(draft);
    setFailure(undefined); setOutcome(null);
    if (!checked.ok) { setProblems(checked.problems); return; }
    setProblems([]); setBusy(true);
    const out = await saveTerm(call(), checked.body);
    setBusy(false);
    if (out.kind === "saved") { setDraft(EMPTY_DRAFT); setAdding(false); setOutcome({ text: t.saved }); reload(); return; }
    const why = out.kind === "unavailable" ? t.unavailable : out.status === 409 ? t.conflict : out.status === 422 ? t.rejected : out.status === 403 ? t.forbidden : t.signedOut;
    if (dialog) setFailure(why); else setOutcome({ text: why, bad: true });
  };
  const withdraw = async (term: AdminTerm) => {
    setBusy(true); setFailure(undefined);
    const out = await withdrawTerm(call(), term.termId);
    setBusy(false);
    if (out.kind === "withdrawn" || (out.kind === "refused" && out.status === 404)) {
      setLeaving(null);
      setOutcome(out.kind === "withdrawn" ? { text: t.withdrawn(term.name) } : { text: t.withdrawGone, bad: true });
      settle(term.termId);
      reload();
      return;
    }
    setFailure(out.kind === "unavailable" ? t.withdrawFailed : out.status === 403 ? t.forbidden : t.signedOut);
  };

  const fields = (
    <>
      <TextField label={t.name} value={draft.name} maxLength={120} onChange={set("name")} error={err("name")} />
      <TextField label={t.startsOn} type="date" value={draft.startsOn} onChange={set("startsOn")} error={err("startsOn")} />
      <TextField label={t.endsOn} type="date" value={draft.endsOn} onChange={set("endsOn")} error={err("endsOn") ?? err("order")} />
      <Select label={t.kind} placeholder={t.kindPlaceholder} value={draft.kind} onChange={set("kind")} error={err("kind")} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL.hr[k] }))} />
      <TextField label={t.sourceUrl} type="url" value={draft.sourceUrl} maxLength={2048} onChange={set("sourceUrl")} error={err("sourceUrl")} />
      <TextField label={t.scopeNote} value={draft.scopeNote} maxLength={500} onChange={set("scopeNote")} error={err("scopeNote")} />
    </>
  );

  return (
    <div data-faculty-exam-term-form="" className={dialog ? styles.form : undefined}>
      <p>{t.lead}</p>
      <Outcome said={outcome} />
      {(rereadFailed || list.kind === "unavailable") && (
        <>
          <Notice tone="warn">{rereadFailed ? t.rereadFailed : t.listUnavailable}</Notice>
          <Button tone="secondary" onClick={reload}>{t.retry}</Button>
        </>
      )}
      {list.kind === "loading" && <p>…</p>}
      {(list.kind === "denied" || list.kind === "signedOut") && <Notice tone="warn">{list.kind === "denied" ? t.forbidden : t.signedOut}</Notice>}
      {list.kind === "ready" && (list.terms.length === 0 ? <p>{t.empty}</p> : (
        <ul className={dialog ? styles.rows : undefined}>
          {list.terms.map((x) => (
            <li key={x.termId} className={dialog ? styles.row : undefined}>
              {/* No "·" in the interface (DIZ-POPR-TEKST): the name, then the dates and kind after commas. */}
              {x.name}, {x.endsOn === null ? `${dayText(x.startsOn, "hr")}; ${t.unknownEnd}` : rangeText(x.startsOn, x.endsOn, "hr")}
              {x.kind !== null && <>, {KIND_LABEL.hr[x.kind]}</>}
              {x.parentTermId !== null && <>, pisani termin</>}
              {!isSettled(x.termId) && <>{" "}<Button tone="quiet" disabled={busy} aria-label={`${t.withdraw}: ${x.name}`} onClick={() => { setOutcome(null); setFailure(undefined); setLeaving(x); }}>{t.withdraw}</Button></>}
            </li>
          ))}
        </ul>
      ))}
      {dialog ? (
        <>
          <Button onClick={() => { setOutcome(null); setFailure(undefined); setProblems([]); setAdding(true); }}>{t.add}</Button>
          <Dialog open={adding} title={t.add} dismissible={!busy} error={failure} onClose={() => setAdding(false)}
            actions={<>
              <Button tone="secondary" onClick={() => { if (!busy) setAdding(false); }} aria-disabled={busy || undefined}>{t.cancel}</Button>
              <Button busy={busy} onClick={() => void submit()}>{t.add}</Button>
            </>}>
            <div className={styles.fields}>
            {fields}
            </div>
          </Dialog>
        </>
      ) : (
        <>
          {fields}
          <Button disabled={busy} onClick={() => void submit()}>{t.add}</Button>
        </>
      )}
      <Dialog open={leaving !== null} title={t.withdrawTitle} dismissible={!busy} error={failure} onClose={() => setLeaving(null)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (!busy) setLeaving(null); }} aria-disabled={busy || undefined}>{t.withdrawCancel}</Button>
          <Button busy={busy} onClick={() => { if (leaving !== null) void withdraw(leaving); }}>{t.withdrawConfirm}</Button>
        </>}>
        <p>{leaving === null ? "" : t.withdrawBody(leaving.name)}</p>
      </Dialog>
    </div>
  );
}
