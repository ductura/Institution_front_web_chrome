"use client";

import { Button, Dialog } from "@ductura/ui";
import { useEffect, useState, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { deadlinesIcs } from "./calendar";
import { TASKS_KEY_PREFIX } from "./desk-extras";
import type { TaskRow } from "./model";
import styles from "../look/look.module.css";
import css from "./PersonalPlan.module.css";

const empty = { note: "", tag: "", priority: "0", deadline: "", goal: "", remind: "" };
const temporary = new Map<string, typeof empty>();
type Props = { row: TaskRow; now: number };
const format = (stamp: string) => new Date(stamp).toLocaleString("hr-HR", { dateStyle: "short", timeStyle: "short" });

function read(key: string) {
  const cached = temporary.get(key);
  if (cached) return cached;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!saved || typeof saved !== "object") return empty;
    const value = { ...empty };
    for (const field of Object.keys(empty) as (keyof typeof empty)[]) {
      const item: unknown = (saved as Record<string, unknown>)[field];
      if (typeof item === "string") value[field] = item;
    }
    return value;
  } catch { return empty; }
}

function download(row: TaskRow, label: string, date: string) {
  const file = deadlinesIcs([{ ...row, id: row.id + (label === "Podsjetnik" ? "-remind" : "-personal"), title: label + " · " + row.title, dueAt: date }], Date.now());
  if (!file) return;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([file.text], { type: "text/calendar;charset=utf-8" }));
  link.download = "moj-plan.ics";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function PersonalPlan({ row, now }: Props) {
  const person = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  if (!person) return null;
  const storageKey = TASKS_KEY_PREFIX + "personal:" + person + ":" + row.id;
  return <Fields key={storageKey} storageKey={storageKey} row={row} now={now} />;
}

function Fields({ row, now, storageKey }: Props & { storageKey: string }) {
  const [value, setValue] = useState(() => read(storageKey));
  const [failed, setFailed] = useState(() => temporary.has(storageKey));
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setValue(read(storageKey));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  function update(field: keyof typeof empty, text: string) {
    const next = { ...read(storageKey), [field]: text };
    setMessage("");
    setValue(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      temporary.delete(storageKey);
      setFailed(false);
    } catch {
      temporary.set(storageKey, next);
      setFailed(true);
    }
  }

  function remind(offset: number) {
    const date = new Date();
    if (offset === 1) date.setHours(date.getHours() + 1);
    else if (offset === 0) {
      date.setDate(date.getDate() + 1);
      date.setHours(9, 0, 0, 0);
    } else {
      date.setTime(Date.parse(value.deadline || row.dueAt));
      date.setDate(date.getDate() + offset);
      if (!(date.getTime() > Date.now())) {
        setMessage("Odaberi kasniji rok za ovaj podsjetnik.");
        return;
      }
    }
    update("remind", new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  }

  const priority = value.priority === "1" ? "Visok prioritet" : value.priority === "-1" ? "Nizak prioritet" : "";
  const summary = [value.tag, priority, value.goal && value.goal + " riječi dnevno", value.deadline && "Osobni rok · " + format(value.deadline)].filter(Boolean).join(" · ");
  const due = Date.parse(value.remind) <= now;
  const official = Date.parse(row.dueAt);
  return (
    <div className={styles.under}>
      <button type="button" className={styles.go} aria-haspopup="dialog" onClick={() => setOpen(true)}>Moj plan</button>
      {summary && <span className={styles.quiet}>{summary}</span>}
      {value.remind && <span role="status" className={due ? styles.told : styles.quiet}>{due ? "Vrijeme je za zadatak" : "Podsjetnik"} · {format(value.remind)}</span>}
      {failed && !open && <span role="alert">Osobne postavke vrijede samo dok je stranica otvorena.</span>}
      <Dialog open={open} sheet title="Moj plan" onClose={() => setOpen(false)} actions={<Button onClick={() => setOpen(false)}>Gotovo</Button>}>
        <div className={css.fields}>
          <strong>{row.title}</strong>
          <small>Osobne postavke automatski se spremaju samo u ovom pregledniku. Nastavnik ih ne vidi.</small>
          {failed && <p role="alert">Spremanje nije uspjelo. Izmjene vrijede samo dok je stranica otvorena.</p>}
          <label>Privatna bilješka<textarea autoComplete="off" rows={3} maxLength={1500} value={value.note} onChange={e => update("note", e.target.value)} /></label>
          <div className={css.pair}>
            <label>Oznaka<input maxLength={32} value={value.tag} onChange={e => update("tag", e.target.value)} /></label>
            <label>Prioritet<select value={value.priority} onChange={e => update("priority", e.target.value)}>
              <option value="0">Uobičajen</option><option value="1">Visok</option><option value="-1">Nizak</option>
            </select></label>
          </div>
          <label>Osobni rok<input type="datetime-local" value={value.deadline} onChange={e => update("deadline", e.target.value)} /></label>
          <small>{Number.isFinite(official) ? "Službeni rok ostaje " + format(row.dueAt) + "." : "Osobni rok ne mijenja uvjete predaje."}
            {Date.parse(value.deadline) > official && " Osobni rok je nakon službenog."}
            {Date.parse(value.deadline) < now && " Osobni rok je prošao."}</small>
          <label>Dnevni cilj u riječima<input type="number" min={1} max={100000} value={value.goal} onChange={e => {
            if (e.target.validity.valid) update("goal", e.target.value);
          }} /></label>
          <label>Podsjetnik<input type="datetime-local" value={value.remind} onChange={e => update("remind", e.target.value)} /></label>
          <div className={css.options}>
            <button type="button" onClick={() => remind(1)}>Za sat vremena</button>
            <button type="button" onClick={() => remind(0)}>Sutra u 9</button>
            <button type="button" onClick={() => remind(-1)}>Dan prije roka</button>
            <button type="button" onClick={() => remind(-3)}>Tri dana prije roka</button>
            {value.remind && <button type="button" onClick={() => update("remind", "")}>Ukloni podsjetnik</button>}
          </div>
          {message && <small role="alert">{message}</small>}
          <small>Podsjetnik se prikazuje uz odabrani zadatak dok su otvoreni Moji zadaci. Za druge obavijesti uvezi događaj u kalendar i provjeri postavke obavijesti.</small>
          {(value.deadline || value.remind) && <div className={css.options}>
            {value.deadline && <button type="button" onClick={() => download(row, "Osobni rok", value.deadline)}>Osobni rok (.ics)</button>}
            {value.remind && <button type="button" onClick={() => download(row, "Podsjetnik", value.remind)}>Podsjetnik (.ics)</button>}
          </div>}
        </div>
      </Dialog>
    </div>
  );
}
