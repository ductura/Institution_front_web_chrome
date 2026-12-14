"use client";

import { useRef, useState } from "react";
import { createApi, type Input } from "@/client/api";
import type { RevisionPlanOperations } from "@/client/revision-plan-types.generated";
import s from "./plan.module.css";

type Draft = Input<"work.revision-plans.post">["body"];
type Plan = RevisionPlanOperations["work.revision-plans.post"]["success"]["body"];
type Item = Plan["items"][number];
type Step = Input<"work.revision-plan-steps.post">["body"];
type Role = "teacher" | "student";
type Props = { documentId: string; role: Role; draft?: Draft; readOnly?: boolean };
const labels = { revised: "Izmijenjeno", kept: "Zadržano", returned: "Vrati na doradu", accepted: "Prihvaćeno" };

export function progress(items: readonly Item[]) {
  const states = items.map(i => i.steps.at(-1)?.state);
  const accepted = states.filter(state => state === "accepted").length;
  const waiting = states.filter(state => state === "revised" || state === "kept").length;
  return { accepted, waiting, remaining: items.length - accepted - waiting };
}

function ItemReview({ item, role, busy, readOnly, save }: {
  item: Item; role: Role; busy: boolean; readOnly: boolean; save: (step: Step) => Promise<boolean>;
}) {
  const [note, setNote] = useState("");
  const last = item.steps.at(-1);
  const waiting = last?.kind === "response";
  const accepted = last?.state === "accepted";
  const canAct = !readOnly && !accepted && (waiting ? role === "teacher" : role === "student");
  const status = accepted ? "Prihvaćeno" : waiting ? "Čeka pregled" : last ? "Vraćeno na doradu" : "Za doradu";
  async function submit(state: Step["state"]) {
    const text = note.trim().normalize("NFC");
    if (busy || !canAct || (state === "returned" && !text) || (state === "accepted" && text)) return;
    if (await save({ kind: waiting ? "decision" : "response", state, ...(text ? { text } : {}) })) setNote("");
  }
  return <details className={s.item}>
    <summary><strong>{item.position}. {item.text}</strong><span>{status}</span></summary>
    {item.steps.map(step => <p key={step.seq}>
      <b>{step.state === "returned" ? "Vraćeno na doradu" : labels[step.state]}</b>
      {step.text && <><br />{step.text}</>}
    </p>)}
    {canAct ? <>
      <label>{waiting ? "Razlog za vraćanje na doradu" : "Opis izmjene ili obrazloženje"}
        <textarea value={note} rows={2} maxLength={2000} disabled={busy} onChange={e => setNote(e.target.value)} />
      </label>
      <div className={s.actions}>
        {waiting ? <>
          <button type="button" data-bare="" disabled={busy || !!note.trim()} onClick={() => void submit("accepted")}>Prihvati stavku</button>
          <button type="button" data-bare="" disabled={busy || !note.trim()} onClick={() => void submit("returned")}>Vrati na doradu</button>
        </> : <>
          <button type="button" data-bare="" disabled={busy} onClick={() => void submit("revised")}>Pošalji izmjenu na pregled</button>
          <button type="button" data-bare="" disabled={busy} onClick={() => void submit("kept")}>Zadržavam tekst</button>
        </>}
      </div>
    </> : !last && <p>Student još nije poslao odgovor.</p>}
  </details>;
}

const unknown = "Nema potvrde spremanja. Osvježi plan prije novog pokušaja.";
const unavailable = "Plan trenutačno nije dostupan. Pokušaj ponovno.";
export function SharedPlan({ documentId, role, draft, readOnly = false }: Props) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const latest = plans.at(-1);
  const plan = plans.find(p => p.id === selected) ?? latest;
  const counts = progress(plan?.items ?? []);
  const params = { documentId };
  const duplicate = draft && latest?.revision === draft.revision && latest.items.length === draft.items.length &&
    latest.items.every((item, i) => item.text === draft.items[i]?.text && item.nodeId === draft.items[i]?.nodeId);
  const invalid = draft && (draft.items.length > 30 || draft.items.some(i => !i.text.trim() || [...i.text].length > 1000)
    || new TextEncoder().encode(JSON.stringify(draft)).length > 16384);

  async function run(action: () => Promise<string>, reading = false) {
    if (lock.current || (!reading && error)) return false;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const problem = await action();
      setError(problem);
      return !problem;
    } catch {
      setError(reading ? unavailable : unknown);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function refresh() {
    void run(async () => {
      const result = await createApi()("work.revision-plans.get", { params, query: undefined, body: undefined });
      if (!result.ok) {
        if (result.status > 0 && result.status < 500) setPlans([]);
        return unavailable;
      }
      setPlans(result.body.plans);
      return "";
    }, true);
  }
  function publish() {
    if (!draft || invalid || duplicate) return;
    void run(async () => {
      const result = await createApi()("work.revision-plans.post", { params, query: undefined, body: draft });
      if (!result.ok) return result.status === 422 ? "Provjeri verziju rada i duljinu uputa pa osvježi plan." : unknown;
      setPlans([...plans, result.body]);
      setSelected("");
      setNotice("Plan je objavljen i dostupan studentu.");
      return "";
    });
  }
  function save(item: Item, body: Step) {
    return run(async () => {
      if (!plan) return unavailable;
      const result = await createApi()("work.revision-plan-steps.post", {
        params: { documentId, planId: plan.id, itemId: item.id }, query: undefined, body,
      });
      if (!result.ok) return result.status === 409 ? "Stavka se promijenila. Osvježi plan." : unknown;
      const step = result.body;
      if (step.text !== (body.text ?? null) || step.seq !== item.steps.length + 1 || step.state !== body.state || step.kind !== body.kind) return unknown;
      setPlans(plans.map(p => p.id !== plan.id ? p : { ...p, items: p.items.map(i =>
        i.id === item.id ? { ...i, steps: [...i.steps, step] } : i) }));
      setNotice("Stavka " + item.position + " je ažurirana.");
      return "";
    });
  }

  return <section className={s.root} aria-label="Zajednički plan">
    <button data-bare="" type="button" aria-expanded={open} disabled={busy} onClick={() => {
      if (!open) refresh();
      setOpen(!open);
    }}>{draft ? "Provjeri plan prije objave" : "Zajednički plan dorade"}<span aria-hidden="true">{open ? "−" : "+"}</span></button>
    <div hidden={!open}>
      <div className={s.actions}><button type="button" data-bare="" disabled={busy} onClick={refresh}>Osvježi plan</button></div>
      {busy && <p role="status">U tijeku…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {draft && !error && <>
        <p>Objavljuješ samo stavke plana za V{draft.revision}. Objavljene upute ostaju sačuvane. Poruku i rok pošalji zasebno u zahtjevu za doradu.</p>
        {invalid ? <p>Skrati plan na najviše 30 stavki i 1000 znakova po stavci ili smanji ukupnu duljinu.</p> :
          duplicate ? <p>Ove su stavke već objavljene.</p> :
          <button type="button" data-bare="" disabled={busy} onClick={publish}>Objavi plan studentu</button>}
      </>}
      {!plan && !busy && !error && <p>Još nema objavljenih planova.</p>}
      {plan && <>
        {plans.length > 1 && <label>Objavljeni plan
          <select value={plan.id} disabled={busy} onChange={e => { setSelected(e.target.value); setNotice(""); }}>
            {plans.map((p, i) => <option key={p.id} value={p.id}>Plan {i + 1}, V{p.revision}</option>)}
          </select>
        </label>}
        <p><b>V{plan.revision}, {counts.accepted} od {plan.items.length} riješeno</b></p>
        <progress aria-label="Prihvaćene stavke" value={counts.accepted} max={plan.items.length} />
        <p>Čeka pregled ({counts.waiting}), za doradu ({counts.remaining})</p>
        {plan.items.map(item => <ItemReview key={item.id + ":" + item.steps.length} role={role} item={item} readOnly={readOnly || !!draft}
          busy={busy || !!error} save={body => save(item, body)} />)}
      </>}
    </div>
  </section>;
}
