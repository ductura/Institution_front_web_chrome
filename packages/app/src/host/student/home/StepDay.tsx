"use client";

import { CalendarPopup } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { homeText as t } from "./messages.hr";
import { zagrebDayOf } from "./week";
import styles from "./Plan.module.css";

const at = (day: string) => new Date(`${day}T12:00:00Z`);
const words = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const short = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The day of one step: a quiet button with the date in words that unfolds the shared calendar under the step. */
export function StepDay({ day, name, onChoose }: { day: string; name: string; onChoose: (day: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState("");
  const opener = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !opener.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => { setOpen(false); opener.current?.focus(); };
  const choose = (next: string | null) => { onChoose(next); close(); };
  return (
    <>
      <button ref={opener} type="button" className={styles.stepDay} data-empty={day === "" || undefined} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`${name}, ${day === "" ? t.plan.noDay : words.format(at(day))}`}
        onClick={() => { setFocus(day || (zagrebDayOf(Date.now()) ?? "")); setOpen(!open); }}>
        {day === "" ? t.plan.noDay : short.format(at(day))}
      </button>
      {open ? (
        <div ref={box} className={styles.stepCalendar}>
          <CalendarPopup focus={focus} onFocusChange={setFocus} value={day} labels={{ ...t.plan.calendar, choose: name }}
            dayLabel={(iso) => words.format(at(iso))} onChoose={choose} onClose={close} />
          {day === "" ? null : <button type="button" className={styles.planAct} onClick={() => choose(null)}>{t.plan.clearDay}</button>}
        </div>
      ) : null}
    </>
  );
}
