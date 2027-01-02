"use client";

import { CloseButton } from "@ductura/ui";
import { completionColor, DateTimeInput, Dialog, HR_DATE_TIME_LABELS } from "@ductura/ui";
import { useId, useMemo, useRef, useEffect, useState, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { zagrebLocalMinute, zagrebInstant, zagrebEpochMs } from "../../../../../../src/lib/i18n/zagreb";
import { useDetails } from "./details";
import { usePlan } from "./PlanParts";
import { retryPlan } from "./plan-store";
import { daysToFirstDeadline, useDailyWords } from "./plan-progress";
import { addDays } from "./week";
import { protoDateTime } from "./format";
import { deadlinesIcs } from "./calendar";
import { TASKS_KEY_PREFIX } from "./desk-extras";
import type { TaskRow } from "./model";
import styles from "../look/look.module.css";
import css from "./PersonalPlan.module.css";

const dateLabels = { ...HR_DATE_TIME_LABELS["datetime-local"], placeholder: "Odaberi datum i vrijeme" };
type PrivateStep = { text: string; done: boolean };
const empty = { steps: [] as PrivateStep[], note: "", tag: "", priority: "0", deadline: "", goal: "", remind: "" };
const temporary = new Map<string, typeof empty>();
type Props = { row: TaskRow; now: number };
const format = (stamp: string) => {
  const ms = zagrebEpochMs(stamp);
  return ms === null ? "" : protoDateTime(new Date(ms).toISOString());
};

function read(key: string) {
  const cached = temporary.get(key);
  if (cached) return cached;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || typeof saved !== "object") return empty;
    const value = { ...empty };
    for (const field of Object.keys(empty) as (keyof typeof empty)[]) {
      const item: unknown = (saved as Record<string, unknown>)[field];
      if (field === "steps") {
        if (Array.isArray(item)) value.steps = item.filter(step => step && typeof step.text === "string"
          && step.text.length <= 180 && typeof step.done === "boolean").slice(0, 100);
      } else if (typeof item === "string") value[field] = item;
    }
    return value;
  } catch { return empty; }
}

const planChanged = new EventTarget();
const datesChanged = new EventTarget();
const personalKey = (person: string, id: string) => TASKS_KEY_PREFIX + "personal:" + person + ":" + id;

// Keep private text and checklist contents out of the calendar.
export function usePrivateDates(ids: readonly string[]): ReadonlyMap<string, { deadline: string; remind: string; priority: number }> {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  const [revision, bump] = useState(0);
  const keys = ids.join(" ");
  useEffect(() => {
    const refresh = () => bump(n => n + 1);
    const sync = (event: StorageEvent) => {
      if (!event.key || (who && event.key.startsWith(personalKey(who, "")))) refresh();
    };
    datesChanged.addEventListener("change", refresh);
    window.addEventListener("storage", sync);
    return () => {
      datesChanged.removeEventListener("change", refresh);
      window.removeEventListener("storage", sync);
    };
  }, [who]);
  return useMemo(() => {
    const dates = new Map<string, { deadline: string; remind: string; priority: number }>();
    if (who && keys) for (const id of keys.split(" ")) {
      const { deadline, remind, priority } = read(personalKey(who, id));
      if (deadline || remind || priority !== "0") dates.set(id, { deadline, remind, priority: priority === "1" ? 1 : priority === "-1" ? -1 : 0 });
    }
    return dates;
  }, [who, keys, revision]);
}

function download(row: TaskRow, label: "Službeni rok" | "Osobni rok" | "Podsjetnik", date: string) {
  const instant = label === "Službeni rok" ? row.dueAt : zagrebInstant(date);
  if (!instant) return;
  const suffix = label === "Službeni rok" ? "" : label === "Podsjetnik" ? "-remind" : "-personal";
  const file = deadlinesIcs([{ ...row, id: row.id + suffix, title: label + ", " + row.title, dueAt: instant }], Date.now());
  if (!file) return;
  downloadBlob(new Blob([file.text], { type: "text/calendar;charset=utf-8" }), "moj-plan.ics");
}

export function PersonalPlan({ row, now }: Props) {
  const person = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  if (!person) return null;
  const storageKey = personalKey(person, row.id);
  return <Fields key={storageKey} storageKey={storageKey} row={row} now={now} />;
}

function Fields({ row, now, storageKey }: Props & { storageKey: string }) {
  const id = useId();
  const [section, select] = useState("Koraci");
  const [value, setValue] = useState(() => read(storageKey));
  const [failed, setFailed] = useState(() => temporary.has(storageKey));
  const [open, setOpen] = useState(false);
  const details = useDetails(row.id, open && row.kind !== "obavijest");
  const previous = useRef("");
  const [backup, setBackup] = useState<typeof empty | null>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("Automatsko spremanje");
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) {
        setValue(read(storageKey)); setBackup(null); previous.current = "";
      }
    };
    const refresh = () => {
      if (open) return;
      setValue(read(storageKey));
      setBackup(null);
      setFailed(temporary.has(storageKey));
    };
    planChanged.addEventListener(storageKey, refresh);
    window.addEventListener("storage", sync);
    return () => {
      planChanged.removeEventListener(storageKey, refresh);
      window.removeEventListener("storage", sync);
    };
  }, [storageKey, open]);

  function update<K extends keyof typeof empty>(field: K, text: (typeof empty)[K], source = String(field)) {
    const current = read(storageKey);
    if (!source || previous.current !== source) setBackup(current);
    previous.current = source;
    save({ ...current, [field]: text });
  }

  function save(next: typeof empty) {
    setMessage("");
    setValue(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      temporary.delete(storageKey);
      setFailed(false);
      setStatus("Spremljeno u pregledniku");
    } catch {
      temporary.set(storageKey, next);
      setFailed(true);
    }
    planChanged.dispatchEvent(new Event(storageKey));
    if (next.deadline !== value.deadline || next.remind !== value.remind || next.priority !== value.priority) datesChanged.dispatchEvent(new Event("change"));
  }

  function remind(offset: number) {
    const current = zagrebLocalMinute(new Date().toISOString());
    const base = value.deadline || zagrebLocalMinute(row.dueAt);
    const date = offset === 1 ? zagrebLocalMinute(new Date(Date.now() + 3600000).toISOString())
      : offset === 0 ? addDays(current.slice(0, 10), 1) + "T09:00"
      : base ? addDays(base.slice(0, 10), offset) + base.slice(10) : "";
    if ((zagrebEpochMs(date) ?? 0) <= Date.now()) {
      setMessage("Odaberi kasniji rok za ovaj podsjetnik.");
      return;
    }
    update("remind", date);
  }

  const priority = value.priority === "1" ? "Visok prioritet" : value.priority === "-1" ? "Nizak prioritet" : "";
  const summary = [value.tag, priority, value.goal && value.goal + " riječi dnevno", value.deadline && "Osobni rok, " + format(value.deadline)].filter(Boolean).join(", ");
  const due = (zagrebEpochMs(value.remind) ?? NaN) <= now;
  const official = Date.parse(row.dueAt);
  const left = details.kind === "ready" && details.min && row.words !== undefined && !row.unknown
    ? Math.max(0, details.min - row.words) : null;
  const days = daysToFirstDeadline(official, zagrebEpochMs(value.deadline), now);
  const progress = useDailyWords(storageKey, now, value.goal && !row.unknown && row.kind !== "obavijest" ? row.words : undefined);
  const named = value.steps.filter(step => step.text.trim());
  const done = named.filter(step => step.done).length;
  const tone = completionColor(done, named.length);
  const close = () => { setOpen(false); previous.current = ""; };
  const add = () => {
    let index = value.steps.findIndex(step => !step.text.trim());
    if (index < 0) {
      index = value.steps.length;
      update("steps", [...value.steps, { text: "", done: false }], "");
    }
    requestAnimationFrame(() => {
      const input = document.getElementById(id + "-step-" + index);
      input?.focus({ preventScroll: true });
      input?.scrollIntoView?.({ block: "nearest" });
    });
  };
  return (
    <div className={styles.under}>
      <button type="button" className={styles.go} aria-haspopup="dialog" onClick={() => { select("Koraci"); setOpen(true); }}>
        <svg className={css.icon} width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/>
        </svg>Moj plan</button>
      {summary && <span className={styles.quiet}>{summary}</span>}
      {value.remind && <span role="status" className={due ? styles.told : styles.quiet}>{due ? "Vrijeme je za zadatak" : "Podsjetnik"}, {format(value.remind)}</span>}
      {failed && !open && <span role="alert">Osobne postavke vrijede samo dok je stranica otvorena.</span>}
      <Dialog open={open} closeOnBackdrop bare title="Moj plan" initialFocus={exit} onClose={close}>
        <div className={css.plan}>
          <header><strong>Moj plan</strong><CloseButton ref={exit} type="button" aria-label="Zatvori" onClick={close} /></header>
          <div className={css.fields} onBlur={() => { previous.current = ""; }}>
          <strong>{row.title}</strong>
          <nav className={css.tabs} aria-label="Dijelovi plana">
            {["Koraci", "Rokovi i cilj", "Bilješke"].map(name => (
              <button type="button" key={name} aria-pressed={section === name} onClick={() => select(name)}>{name}</button>
            ))}
          </nav>
          {section === "Koraci" && <>
            {(row.kind === "rad" || row.kind === "zadatak") && <SharedSteps id={row.id} />}
            <strong style={{ color: tone }}>Privatni koraci{named.length > 0 && ", " + done + "/" + named.length}</strong>
            {value.steps.map((step, index) => <div className={css.step} key={index}>
              <label>
                <input style={{ accentColor: tone }} aria-label={"Dovršeno, " + (step.text || index + 1)} type="checkbox" checked={step.done}
                  onChange={() => update("steps", value.steps.map((v, i) => i === index ? { ...v, done: !v.done } : v), "")} />
              </label>
              <input aria-label="Naziv koraka" placeholder="Naziv koraka" type="text" maxLength={180} id={id + "-step-" + index}
                value={step.text} onKeyDown={e => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing && step.text.trim() && value.steps.length < 100) { e.preventDefault(); add(); }
                }} onChange={e => update("steps", value.steps.map((v, i) => i === index ? { ...v, text: e.target.value } : v), "step" + index)} />
              <button type="button" aria-label="Ukloni privatni korak" onClick={() => {
                update("steps", value.steps.filter((_, i) => i !== index), "");
                requestAnimationFrame(() => addButton.current?.focus());
              }}>×</button>
            </div>)}
            <button type="button" className={css.textAction} ref={addButton} onClick={add} disabled={value.steps.length >= 100}>+ Dodaj privatni korak</button>
          </>}
          {failed && <p role="alert">Spremanje nije uspjelo. Izmjene vrijede samo dok je stranica otvorena.</p>}
          {section === "Bilješke" && <>
          <label>Privatna bilješka<textarea autoComplete="off" rows={3} maxLength={1500} value={value.note} onChange={e => update("note", e.target.value)} /></label>
          <div className={css.pair}>
            <label>Oznaka<input maxLength={32} value={value.tag} onChange={e => update("tag", e.target.value)} /></label>
            <label>Prioritet<select value={value.priority} onChange={e => update("priority", e.target.value)}>
              <option value="0">Uobičajen</option><option value="1">Visok</option><option value="-1">Nizak</option>
            </select></label>
          </div>
          <small>Plan se sprema samo u ovom pregledniku. Nastavnik ga ne vidi. Na zajedničkom uređaju drugi korisnici preglednika mogu ga pročitati.</small>
          <button type="button" className={css.textAction} onClick={() => { setBackup(value); previous.current = ""; save(empty); }}>Očisti plan</button>
          </>}
          {section === "Rokovi i cilj" && <>
          <div><label htmlFor={id + "-deadline"}>Osobni rok</label>
            <DateTimeInput className={css.date} labels={dateLabels} id={id + "-deadline"} type="datetime-local" value={value.deadline} onChange={e => update("deadline", e.target.value)} />
            {value.deadline && !zagrebInstant(value.deadline) && <small role="alert">Provjeri vrijeme u zagrebačkoj vremenskoj zoni.</small>}
          </div>
          <small>{Number.isFinite(official) ? "Službeni rok ostaje " + format(row.dueAt) + "." : "Osobni rok ne mijenja uvjete predaje."}
            {(zagrebEpochMs(value.deadline) ?? NaN) > official && " Osobni rok je nakon službenog. Procjena prati raniji rok."}
            {(zagrebEpochMs(value.deadline) ?? NaN) < now && " Osobni rok je prošao."}</small>
          <label>Dnevni cilj u riječima<input type="number" min={1} max={100000} value={value.goal} onChange={e => {
            if (e.target.validity.valid) update("goal", e.target.value);
          }} /></label>
          {progress !== null && <small>Danas +{progress} / {value.goal} riječi od prvog današnjeg mjerenja.
            {progress >= Number(value.goal) && " Cilj je ostvaren."}</small>}
          {left === null && details.kind !== "loading" && <small>{row.unknown || row.words === undefined || row.kind === "obavijest"
            ? "Mjerenje napretka zahtijeva aktivan rad s poznatim brojem riječi."
            : "Za procjenu je potreban minimalni broj riječi."}</small>}
          {left !== null && <small className={css.estimate}>{left ? "Do minimuma još " + left + " riječi." : "Minimalni opseg je postignut."}
            {left > 0 && days > 0 && Number.isFinite(days) && " Do roka treba pisati oko " + Math.ceil(left / days) + " riječi dnevno."}</small>}
          <div><label htmlFor={id + "-remind"}>Podsjetnik</label>
            <DateTimeInput className={css.date} labels={dateLabels} id={id + "-remind"} type="datetime-local" value={value.remind} onChange={e => update("remind", e.target.value)} />
            {value.remind && !zagrebInstant(value.remind) && <small role="alert">Provjeri vrijeme u zagrebačkoj vremenskoj zoni.</small>}
          </div>
          <div className={css.options}>
            <button type="button" onClick={() => remind(1)}>Za sat vremena</button>
            <button type="button" onClick={() => remind(0)}>Sutra u 9</button>
            <button type="button" onClick={() => remind(-1)}>Dan prije roka</button>
            <button type="button" onClick={() => remind(-3)}>Tri dana prije roka</button>
            <button type="button" disabled={!value.remind} onClick={() => update("remind", "")}>Ukloni</button>
          </div>
          {message && <small role="alert">{message}</small>}
          <small>Podsjetnik se prikazuje uz zadatak dok je otvoren prikaz Moji zadaci. Za obavijesti izvan aplikacije uvezi .ics u kalendar i provjeri postavke obavijesti.</small>
          <strong>Izvoz u kalendar (.ics)</strong>
          {!Number.isFinite(official) && !value.deadline && !value.remind && <small>Odaberi rok ili podsjetnik za izvoz.</small>}
          {(Number.isFinite(official) || value.deadline || value.remind) && <div className={css.options}>
            {Number.isFinite(official) && <button type="button" onClick={() => download(row, "Službeni rok", row.dueAt)}>Službeni rok</button>}
            {value.deadline && <button type="button" onClick={() => download(row, "Osobni rok", value.deadline)}>Osobni rok</button>}
            {value.remind && <button type="button" onClick={() => download(row, "Podsjetnik", value.remind)}>Podsjetnik</button>}
          </div>}
          </>}
          </div>
          <footer>
            <small role="status">{failed ? "Nije spremljeno" : status}</small>
            <button type="button" title="Vrati prethodnu verziju plana" disabled={!backup} onClick={() => {
              if (backup) { save(backup); setStatus("Vraćena prethodna verzija"); setBackup(null); previous.current = ""; }
            }}>Poništi</button>
            <button type="button" disabled={failed} className={css.done} onClick={close}>Gotovo</button>
          </footer>
        </div>
      </Dialog>
    </div>
  );
}

function SharedSteps({ id }: { id: string }) {
  const plan = usePlan(id);
  const done = plan.steps.filter(step => step.done).length;
  const tone = completionColor(done, plan.steps.length);
  return <>
    {plan.steps.length > 0 && <>
      <strong style={{ color: tone }}>Koraci zadatka, {done} od {plan.steps.length}</strong>
      <div className={css.shared}>
        {plan.steps.map(step => <button type="button" key={step.id} role="checkbox" aria-checked={step.done}
          onClick={() => plan.toggle(step.id, !step.done)}>
          <span aria-hidden="true" style={{ color: tone }}>{step.done ? "✓" : ""}</span>{step.text}
        </button>)}
      </div>
    </>}
    {plan.temporary && <button type="button" onClick={() => void retryPlan(id)}>Ponovno spremi korake</button>}
  </>;
}
