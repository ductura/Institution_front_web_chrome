"use client";

import { Button, Checkbox, hrCount } from "@ductura/ui";
import { useId, useState } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { deadlinesIcs, exportable, ICS_FILE } from "./calendar";
import styles from "./Home.module.css";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";

/** Hands the text to the browser as a file through the one download helper (no-direct-api); nothing leaves the browser. */
function saveFile(text: string): void {
  downloadBlob(new Blob([text], { type: "text/calendar;charset=utf-8" }), ICS_FILE);
}

/**
 * F4-STU-R12 (NF-1 P-14, E-2f, R-49): under "Moji zadaci", "Dodaj rokove u kalendar" saves `ductura-rokovi.ics`
 * with the deadlines of the unsubmitted tasks. With none left the button stays focusable but dimmed and says why.
 */
export function DeadlinesExport({ rows, save = saveFile }: { rows: readonly TaskRow[]; save?: (text: string) => void }) {
  const note = useId();
  const [result, setResult] = useState<"empty" | "failed" | number | null>(null);
  // STE-KAL-1: the student picks which courses go into the file; all are picked until they say otherwise.
  const courses = [...new Set(exportable(rows).map(row => row.course))];
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const chosen = rows.filter(row => !skipped.has(row.course));
  const count = exportable(chosen).length;
  const open = count > 0;
  const noneChosen = courses.length > 0 && courses.every(course => skipped.has(course));
  const toggle = (course: string) => {
    setResult(null);
    setSkipped(prev => { const next = new Set(prev); if (!next.delete(course)) next.add(course); return next; });
  };
  const failed = open && result === "failed";
  const allSubmitted = rows.length > 0 && rows.every(row => row.kind === "predano");
  const run = () => {
    try {
      const file = deadlinesIcs(chosen, Date.now());
      if (!file) { setResult("empty"); return; }
      save(file.text);
      setResult(file.count);
    } catch {
      setResult("failed");
    }
  };
  return (
    <div className={styles.ics}>
      {courses.length > 1 ? (
        <fieldset className={styles.icsCourses}>
          <legend>{t.icsCourses}</legend>
          {courses.map(course => (
            <Checkbox key={course} label={course} checked={!skipped.has(course)} onChange={() => toggle(course)} />
          ))}
        </fieldset>
      ) : null}
      <Button tone="secondary" aria-disabled={!open || undefined} aria-describedby={failed ? note + "-error" : note} onClick={run}>
        {failed ? t.retry : t.icsButton}
      </Button>
      <span className={styles.meta} id={note}>{open ? <><strong>{hrCount(count, t.desk.deadlineForms)}</strong>{". "}{t.icsNote}</> : noneChosen ? t.icsNoCourse : allSubmitted ? t.icsAllSubmitted : t.icsNone}</span>
      {failed ? <p className={styles.meta} role="alert" id={note + "-error"}>{t.icsFailed}</p> : null}
      <p className={styles.meta} role="status">
        {open && typeof result === "number" ? t.icsDone.replace("{n}", String(result))
          : !open && result === "empty" ? t.icsNone : null}
      </p>
    </div>
  );
}
