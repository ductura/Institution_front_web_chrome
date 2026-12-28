"use client";

// STE-KOL-2: the student's star and own colour of one course (study-marks.ts). Never sent to the server.
import { useId, useRef, useState } from "react";

import look from "../look/look.module.css";
import { coursePageText as t } from "./messages.hr";
import { COLOR_SLOTS, setColor, toggleStar, useStudyMarks } from "./study-marks";
import styles from "./CourseSections.module.css";

/** `own`: the colour the course has until the student chooses another. */
export function CourseMarks({ courseId, own }: { courseId: string; own: number }) {
  const marks = useStudyMarks();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const starred = marks.stars.includes(courseId);
  const color = marks.colors[courseId];
  const dot = (slot: number | null, name: string) => (
    <label key={name} data-slot={slot ?? own}>
      <input type="radio" name={id} checked={(color ?? null) === slot} onChange={() => setColor(courseId, slot)} />
      <span className={look.sr}>{name}</span>
    </label>
  );
  return (
    <div className={styles.marks} role="group" aria-label={t.marks} data-open={open || undefined}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        opener.current?.focus();
      }}>
      <button type="button" className={styles.star} aria-pressed={starred} aria-describedby={`${id}-note`} onClick={() => toggleStar(courseId)}>
        <span aria-hidden="true">{starred ? "★" : "☆"}</span>{starred ? t.starred : t.star}
      </button>
      <button ref={opener} type="button" className={styles.star} aria-expanded={open} aria-controls={`${id}-colors`} onClick={() => setOpen(!open)}>
        <i className={styles.swatch} aria-hidden="true" />{color === undefined ? t.color : t.colorChosen.replace("{name}", t.colors[color]!.toLowerCase())}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <p id={`${id}-note`}>{t.marksNote}</p>
      {/* It opens in the page and moves what stands below, so it never covers the text. */}
      <div id={`${id}-colors`} className={styles.palette} inert={!open}>
        <div role="radiogroup" aria-label={t.color}>
          {dot(null, t.colorDefault)}
          {COLOR_SLOTS.map((slot) => dot(slot, t.colors[slot]!))}
        </div>
      </div>
    </div>
  );
}
