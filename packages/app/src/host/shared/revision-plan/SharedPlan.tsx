"use client";

import { completionColor } from "@ductura/ui";
import type { HostSectionContext } from "@/components/editor/EditorPageWork";
import { useEffect, useEffectEvent, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createApi, type Input } from "@/client/api";
import type { RevisionPlanOperations } from "@/client/revision-plan-types.generated";
import { answerWithKey } from "../actions/request-key";
import { StudentSource, usePlanSources, type VisitQuote } from "./StudentSource";
import { noteDraft } from "./pending-note";
import { PlanOutcome } from "./PlanOutcome";
import s from "./plan.module.css";

type Draft = Input<"work.revision-plans.post">["body"];
export type Plan = RevisionPlanOperations["work.revision-plans.post"]["success"]["body"];
type Item = Plan["items"][number];
type Step = Omit<Input<"work.revision-plan-steps.post">["body"], "requestKey">;
type Role = "teacher" | "student";
type Props = { documentId: string; role: Role; draft?: Draft; readOnly?: boolean;
  editor?: HostSectionContext["editor"]; visitQuote?: VisitQuote;
  onPublished?: (plan: Plan) => void;
  submittedRevision?: number | null;
  contextFor?: (plan: Plan, item: Item, expand: boolean) => ReactNode;
};
const labels = { revised: "Izmijenjeno", kept: "Zadržano", returned: "Vrati na doradu", accepted: "Prihvaćeno" };

export function progress(items: readonly Item[]) {
  const counts = { accepted: 0, waiting: 0, remaining: 0 };
  for (const item of items) counts[group(item)]++;
  return counts;
}

type Filter = "remaining" | "waiting" | "accepted";
function group(item: Item): Filter {
  const state = item.steps.at(-1)?.state;
  return state === "accepted" ? "accepted" : state === "kept" || state === "revised" ? "waiting" : "remaining";
}

function ItemReview({ hidden, expand, draftKey, owner, item, role, busy, readOnly, context, save }: {
  hidden: boolean; expand: boolean; context?: ReactNode | ((shown: boolean) => ReactNode); draftKey: string; owner: string | null; item: Item; role: Role; busy: boolean; readOnly: boolean; save: (step: Step) => Promise<boolean>;
}) {
  const [shown, setShown] = useState(false);
  const [history, setHistory] = useState(false);
  const older = Math.max(0, item.steps.length - 2);
  const last = item.steps.at(-1);
  const waiting = last?.kind === "response";
  const accepted = last?.state === "accepted";
  const canAct = !readOnly && !accepted && (waiting ? role === "teacher" : role === "student");
  const [storage] = useState(() => noteDraft(draftKey, owner));
  const [note, setNote] = useState(() => canAct ? storage.read() : "");
  const [localOnly, setLocalOnly] = useState(false);
  function change(text: string) {
    setNote(text);
    setLocalOnly(!storage.write(text));
  }
  const status = accepted ? "Prihvaćeno" : waiting ? "Čeka pregled" : last ? "Vraćeno na doradu" : "Za doradu";
  async function submit(state: Step["state"]) {
    const text = note.trim().normalize("NFC");
    if (hidden || busy || !canAct || (state === "returned" && !text) || (state === "accepted" && text)) return;
    if (await save({ kind: waiting ? "decision" : "response", state, ...(text ? { text } : {}) })) change("");
  }
  return <details onToggle={e => setShown(e.currentTarget.open)} hidden={hidden} open={expand} className={s.item} data-state={group(item)} data-position={item.position} data-review={role === "teacher" && context ? "" : undefined}>
    <summary><span className={s.number}>{item.position}</span>
      <span className={s.instruction}><strong>{item.text}</strong><small>{status}</small></span>
    </summary>
    {typeof context === "function" ? context(shown && !hidden) : context}
    {older > 0 && <button type="button" className={s.history} data-bare="" aria-expanded={history}
      onClick={() => setHistory(!history)}>{history ? "Sakrij ranije korake" : `Raniji koraci (${older})`}</button>}
    {item.steps.slice(history ? 0 : older).map(step => <p key={step.seq} data-step={step.kind}>
      <b>{role === "teacher" && step.kind === "response" && "Odgovor studenta, "}{step.state === "returned" ? "Vraćeno na doradu" : labels[step.state]}</b>
      {step.text && <><br />{step.text}</>}
    </p>)}
    {canAct ? <>
      <label>{waiting ? "Razlog za vraćanje na doradu" : "Opis izmjene ili obrazloženje"}
        <textarea value={note} rows={2} maxLength={2000} disabled={busy} onChange={e => change(e.target.value)} />
      </label>
      {note && localOnly && <p role="status">Nacrt je dostupan samo dok je ovaj prikaz otvoren.</p>}
      <div className={s.actions}>
        {waiting ? <>
          <button type="button" data-bare="" disabled={busy || !!note.trim()} onClick={() => void submit("accepted")}>Prihvati stavku</button>
          <button type="button" data-bare="" disabled={busy || !note.trim()} onClick={() => void submit("returned")}>Vrati na doradu</button>
        </> : <>
          <button type="button" data-bare="" disabled={busy} onClick={() => void submit("revised")}>Pošalji izmjenu na pregled</button>
          <button type="button" data-bare="" disabled={busy} onClick={() => void submit("kept")}>Zadržavam tekst</button>
        </>}
      </div>
    </> : role === "teacher" && !last && <p>Student još nije poslao odgovor.</p>}
  </details>;
}

const unknown = "Nema potvrde spremanja. Osvježi plan prije novog pokušaja.";
const unavailable = "Plan trenutačno nije dostupan. Pokušaj ponovno.";
export function SharedPlan(props: Props) {
  const { documentId, role, draft, editor, visitQuote, onPublished, contextFor, readOnly = false, submittedRevision } = props;
  const [cursor, setCursor] = useState<{ planId: string; itemId: string; revision: number } | null>(null);
  const review = useRef<HTMLDivElement>(null);
  const reviewLabel = useId();
  const entry = useRef<HTMLButtonElement>(null);
  const overview = useRef<HTMLDivElement>(null);
  const restoreOverview = useRef(false);
  const [filter, setFilter] = useState<Filter | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [linked, setLinked] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [owner, setOwner] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const latest = plans.at(-1);
  const plan = plans.find(p => p.id === selected) ?? latest;
  const pending = useMemo(() => new Map(), [documentId, owner]);
  const sources = usePlanSources(documentId, open && role === "student", plans, plan);
  const counts = progress(plan?.items ?? []);
  const active = filter && counts[filter] ? filter : null;
  const next = plan?.items.find(i => i.steps.at(-1)?.state === "returned") ??
    plan?.items.find(i => group(i) === "remaining");
  const waiting = plan?.items.filter(item => group(item) === "waiting").sort((a, b) => a.position - b.position) ?? [];
  const reviewing = !!plan && cursor?.planId === plan.id && cursor.revision === submittedRevision &&
    !readOnly && !draft && role === "teacher" && submittedRevision > plan.revision;
  const current = reviewing ? waiting.find(item => item.id === cursor.itemId) ?? waiting[0] : undefined;
  const guided = !draft && !readOnly && role === "teacher" && !!plan && !!submittedRevision && submittedRevision > plan.revision;
  const following = current && waiting.length > 1 ? waiting[(waiting.indexOf(current) + 1) % waiting.length] : undefined;
  function show(item?: Item) {
    restoreOverview.current = !item;
    setExpanded(false);
    setFilter(null);
    setCursor(plan && item && submittedRevision ? { planId: plan.id, itemId: item.id, revision: submittedRevision } : null);
  }
  useEffect(() => {
    if (!open) return;
    if (!reviewing) {
      if (restoreOverview.current) (entry.current && !entry.current.disabled ? entry.current : overview.current)?.focus();
      restoreOverview.current = false;
      return;
    }
    // Focus the new instruction, never a decision button or the phone keyboard.
    const summary = current && panel.current?.querySelector<HTMLElement>('details[data-position="' + current.position + '"] > summary');
    const target = error ? review.current?.querySelector<HTMLButtonElement>('[role="alert"] button') : summary;
    (target || review.current)?.focus({ preventScroll: true });
    review.current?.scrollIntoView?.({ block: "start" });
  }, [reviewing, current?.id, current?.position, open, error]);
  function goToNext() {
    setFilter(null);
    requestAnimationFrame(() => {
      const row = panel.current?.querySelector<HTMLDetailsElement>('details[data-position="' + next?.position + '"]');
      if (!row) return;
      row.open = true;
      row.querySelector("summary")?.focus({ preventScroll: true });
      row.scrollIntoView({ block: "start" });
    });
  }
  const params = { documentId };
  const payload = !draft || linked ? draft : {
    revision: draft.revision, items: draft.items.map(({ text, nodeId }) => ({ text, nodeId })),
  };
  const duplicate = draft && latest?.revision === draft.revision && latest.items.length === draft.items.length &&
    latest.items.every((item, i) => item.text === draft.items[i]?.text && item.nodeId === draft.items[i]?.nodeId &&
      (!linked || item.threadId === draft.items[i]?.threadId));
  const invalid = draft && (draft.items.length > 30 || draft.items.some(i => !i.text.trim() || [...i.text].length > 1000)
    || new TextEncoder().encode(JSON.stringify(payload)).length > 16384);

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
      // A teacher can open this dialog without ever mounting the student editor.
      // Only restore notes after the work and the signed-in session are known.
      if (!draft && !readOnly && result.body.plans.length) {
        const profile = await createApi()("profile.me.get", { params: undefined, query: undefined, body: undefined }).catch(() => null);
        const tag = profile?.ok ? profile.body.sessionTag : null;
        if (owner && tag !== owner) {
          if (tag || profile?.status === 401) { setPlans([]); setOwner(null); }
          return unavailable;
        }
        setOwner(tag || null);
      }
      setLinked(result.body.linked === true);
      if (!selected && latest?.id !== result.body.plans.at(-1)?.id) {
        setFilter(null);
        setExpanded(false);
      }
      setPlans(result.body.plans);
      return "";
    }, true);
  }
  // Recheck on return from another app or after reconnecting, never on a timer.
  // Leave an in-progress edit alone, including its cursor and mobile keyboard.
  const resume = useEffectEvent(() => {
    if (!panel.current || document.hidden || !navigator.onLine || lock.current) return;
    if (Array.from(panel.current.querySelectorAll("textarea")).some(el => el.value || el === document.activeElement)) return;
    refresh();
  });
  useEffect(() => {
    if (!open || draft) return;
    const onReturn = () => resume();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", onReturn);
    };
  }, [open, draft]);

  function publish() {
    if (!payload || invalid || duplicate) return;
    void run(async () => {
      const result = await createApi()("work.revision-plans.post", { params, query: undefined, body: payload });
      if (!result.ok) return result.status === 422 ? "Provjeri verziju rada i duljinu uputa pa osvježi plan." : unknown;
      setPlans([...plans, result.body]);
      onPublished?.(result.body);
      setSelected("");
      setNotice("Plan je objavljen i dostupan studentu.");
      return "";
    });
  }
  function save(item: Item, body: Step) {
    return run(async () => {
      if (!plan) return unavailable;
      const expected = (step: Item["steps"][number]) => step.text === (body.text ?? null) && step.seq === item.steps.length + 1
        && step.state === body.state && step.kind === body.kind;
      // The number of steps is part of the key's content: the same decision in the next round is another step.
      const result = await answerWithKey(`work.revision-plan-steps.post:${documentId}:${plan.id}:${item.id}`, { ...body, steps: item.steps.length },
        (requestKey) => createApi()("work.revision-plan-steps.post", {
          params: { documentId, planId: plan.id, itemId: item.id }, query: undefined, body: { ...body, requestKey },
        }), { expected: (answer) => answer.ok && expected(answer.body) });
      if (!result.ok) return result.status === 409 ? "Stavka se promijenila. Osvježi plan." : unknown;
      const step = result.body;
      if (!expected(step)) return unknown;
      setPlans(plans.map(p => p.id !== plan.id ? p : { ...p, items: p.items.map(i =>
        i.id === item.id ? { ...i, steps: [...i.steps, step] } : i) }));
      if (current && current.id === item.id) {
        if (following) show(following);
        setNotice("Stavka " + item.position + (step.state === "accepted" ? " je prihvaćena." : " je vraćena na doradu."));
      } else setNotice("Stavka " + item.position + " je ažurirana.");
      return "";
    });
  }

  return <section ref={panel} className={s.root} data-role={role} aria-label="Zajednički plan">
    <button data-bare="" type="button" aria-expanded={open} disabled={busy} onClick={() => {
      if (!open) refresh();
      setOpen(!open);
    }}>{draft ? "Provjeri plan prije objave" : "Zajednički plan dorade"}<span aria-hidden="true">{open ? "−" : "+"}</span></button>
    <div hidden={!open}>
      <div className={s.head}>
        {plan && <strong>V{plan.revision}, {counts.accepted} od {plan.items.length} riješeno</strong>}
        <button type="button" data-bare="" disabled={busy} onClick={refresh}>Osvježi plan</button>
      </div>
      {busy && <p role="status">U tijeku…</p>}
      {error && !reviewing && <p role="alert">{error}</p>}
      {notice && !reviewing && <p role="status">{notice}</p>}
      {draft && !error && <>
        <p>Objavljuješ samo stavke plana za V{draft.revision}. Objavljene upute ostaju sačuvane. Poruku i rok pošalji zasebno u zahtjevu za doradu.</p>
        {invalid ? <p>Skrati plan na najviše 30 stavki i 1000 znakova po stavci ili smanji ukupnu duljinu.</p> :
          duplicate ? <p>Ove su stavke već objavljene.</p> :
          <button type="button" data-bare="" disabled={busy} onClick={publish}>Objavi plan studentu</button>}
      </>}
      {!plan && !busy && !error && <p>Još nema objavljenih planova.</p>}
      {plan && <>
        {guided && !reviewing && waiting.length > 0 &&
          <button ref={entry} type="button" className={s.jump} data-bare="" disabled={busy || !!error}
            onClick={() => { setNotice(""); show(waiting[0]); }}>Pregledaj odgovore ({waiting.length})</button>}
        {reviewing && <div ref={review} className={s.queue} tabIndex={-1} role="group" aria-label="Pregled odgovora" aria-describedby={reviewLabel}>
          <div><span><strong>Predano V{submittedRevision}</strong>
            <small id={reviewLabel} aria-live="polite" aria-atomic="true">{current ? "Stavka " + current.position + " od " + plan.items.length + ", za pregled (" + waiting.length + ")" : "Nema više odgovora za pregled."}</small></span>
            <button type="button" data-bare="" disabled={busy} onClick={() => show()}>Sve stavke</button>
            {following && <button type="button" data-bare="" disabled={busy || !!error}
              aria-label={"Preskoči na stavku " + following.position}
              onClick={() => { setNotice(""); show(following); }}>Preskoči →</button>}</div>
          {error && <p role="alert">{error} <button type="button" data-bare="" disabled={busy} onClick={refresh}>Osvježi stavke</button></p>}
          {notice && <p role="status">{notice}</p>}
        </div>}
        {open && !draft && !busy && !error && plan === latest && plan.items.length > 0 && counts.accepted === plan.items.length &&
          <PlanOutcome key={documentId + ":" + plan.id} documentId={documentId} teacher={role === "teacher" && !readOnly} />}
        <div hidden={reviewing}>
        {plans.length > 1 && <label>Objavljeni plan
          <select value={plan.id} disabled={busy} onChange={e => { setSelected(e.target.value); setExpanded(false); setFilter(null); setNotice(""); }}>
            {plans.map((p, i) => <option key={p.id} value={p.id}>Plan {i + 1}, V{p.revision}</option>)}
          </select>
        </label>}
        <progress style={{ "--completion": completionColor(counts.accepted, plan.items.length) } as CSSProperties} aria-label="Prihvaćene stavke" value={counts.accepted} max={plan.items.length} />
        <div ref={overview} className={s.filters} tabIndex={-1} role="group" aria-label="Filtriraj stavke po statusu">
          {([["remaining", "Za doradu"], ["waiting", "Čeka pregled"], ["accepted", "Prihvaćeno"]] as const).map(([id, label]) =>
            <button type="button" key={id} data-bare="" aria-pressed={active === id}
              disabled={!counts[id]} onClick={() => setFilter(active === id ? null : id)}>
              <b>{counts[id]}</b>{label}
            </button>)}
        </div>
        {active && <button type="button" data-bare="" onClick={() => setFilter(null)}>Prikaži sve stavke ({plan.items.length})</button>}
        {!draft && role === "teacher" && contextFor &&
          <button type="button" data-bare="" className={s.jump} onClick={() => {
            setFilter(null);
            setExpanded(!expanded);
          }}>{expanded ? "Sažmi sve stavke" : "Prikaži sve izmjene"}</button>}
        {role === "student" && !readOnly && next && !active &&
          <button type="button" data-bare="" className={s.jump} onClick={goToNext}>
            {next.steps.length ? "Nastavi doradu" : "Otvori sljedeću stavku"} ({next.position}) <span aria-hidden="true">↓</span>
          </button>}
        {role === "student" && !next && (counts.waiting > 0 || plan !== latest) && <p>{counts.waiting ? "Nastavnik još pregledava tvoje odgovore." : "Sve su stavke prihvaćene."}</p>}
        </div>
        {plan.items.map(item => {
          const selectedItem = current?.id === item.id;
          const showDetails = reviewing ? selectedItem : expanded;
          const key = JSON.stringify([documentId, role, plan.id, item.id, item.steps.length]);
          return <ItemReview key={key} draftKey={key} owner={owner} role={role} item={item} readOnly={readOnly || !!draft}
            hidden={reviewing ? !selectedItem : !!active && group(item) !== active} expand={showDetails}
            context={role === "student" && item.threadId
              ? (shown: boolean) => <StudentSource pending={pending} editor={open && shown && !readOnly ? editor : null} documentId={documentId}
                sources={sources} item={item} revision={plan.revision} visit={readOnly ? undefined : visitQuote} />
              : !draft && role === "teacher" && contextFor?.(plan, item, showDetails)}
            busy={busy || !!error || (reviewing && !selectedItem)} save={body => save(item, body)} />;
        })}
      </>}
    </div>
  </section>;
}
