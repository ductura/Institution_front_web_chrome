"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Select } from "@ductura/ui";

import { messagesHr } from "../../../../../../locales/hr";
import type { MentoredWork, MentoredWorkType } from "../../../../../../src/components/teacher/mentored-works-read";
import { appHref } from "../../../../../../src/components/shell/nav";
import { overviewText as t } from "./messages.hr";
import { ofType, overviewRows, readOutcome, type OverviewRow, type WorkProgress } from "./overview-model";
import { readOverview, type OverviewCall } from "./overview-read";
import styles from "./MentorshipsPage.module.css";

const TYPES: readonly MentoredWorkType[] = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"];
const typeText: Record<string, string> = messagesHr.teacher.assignment.workTypes;

/**
 * NF-6 MK-11: "Moji studenti" on N-16, under the works list. One card per work (DIZ-KARTICE-MOJI-STUDENTI,
 * the student, the work, its stage and its state), "čeka Vas" first. It reads on its own: while it
 * loads or when it fails the works list above stays, and a failure says so with a retry. `now` is for tests.
 */
export function MyStudents({ works, call, base, now = Date.now, fallback, journal }:
  { works: readonly MentoredWork[]; call: () => OverviewCall; base: string; now?: () => number;
    /** A quiet link beside the heading (the practice journals of the students). */
    journal?: ReactNode;
    /** The plain list of the works, shown instead of the cards while the overview cannot be read (a work is never listed twice). */
    fallback?: ReactNode }) {
  const [progress, setProgress] = useState<ReadonlyMap<string, WorkProgress> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [type, setType] = useState<MentoredWorkType | "">("");

  useEffect(() => {
    let live = true;
    setProgress(null);
    void readOverview(call(), works).then((next) => { if (live) setProgress(next); });
    return () => { live = false; };
    // `call` is stable per mount; the attempt is what reads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [works, attempt]);

  const rows = useMemo(() => (progress === null ? [] : overviewRows(works, progress, now())), [works, progress, now]);
  if (works.length === 0) return null;

  const outcome = progress === null ? "ok" : readOutcome(progress);
  const retry = <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>;
  const shown = ofType(rows, type);

  const error = outcome === "none" ? t.unavailable : outcome === "signedOut" ? t.signedOut : undefined;
  return (
    <div data-testid="my-students" data-state={progress === null ? "loading" : outcome}>
      <section className={styles.section} aria-labelledby="moji-studenti-h" aria-busy={progress === null || undefined}>
        <div className={styles.head}>
          <h2 id="moji-studenti-h" className={styles.h}>{t.title}</h2>
          {journal}
        </div>
        {error ? <p role="alert" className={styles.quiet}>{error}</p>
          : progress === null ? <p role="status" className={styles.quiet}>Učitavanje…</p>
            : (
              <>
                <p className={styles.quiet}>{t.lead}</p>
                {outcome === "partly" && <p role="status" className={styles.quiet}>{t.partly} {retry}</p>}
                <Select className={styles.filter} label={t.filter} value={type} options={[{ value: "", label: t.filterAll }, ...TYPES.map((value) => ({ value, label: typeText[value] ?? value }))]}
                  onChange={(event) => setType(event.currentTarget.value as MentoredWorkType | "")} />
                {shown.length === 0 ? <p className={styles.quiet}>{t.emptyFilter}</p>
                  : <ul className={styles.rows} aria-label={t.caption}>{shown.map((row) => <StudentRow key={row.key} row={row} base={base} />)}</ul>}
              </>
            )}
      </section>
      {outcome === "none" && <p>{retry}</p>}
      {outcome === "none" || outcome === "signedOut" ? fallback : null}
    </div>
  );
}

/**
 * Daniel 18. 12.: one work as a tight row on a hairline (no card): the student, the work with its stage and
 * whose turn it is, and the work as its one quiet link (heavier when it waits on the mentor).
 */
function StudentRow({ row, base }: { row: OverviewRow; base: string }) {
  const { href } = row;
  const id = `moji-studenti-${row.key}`;
  return (
    <li className={styles.row}>
      <strong className={styles.rowName}>{row.name}</strong>
      <span id={id} className={styles.rowMeta}>
        <span>{`${typeText[row.workType] ?? ""} „${row.title}”`}</span>
        <span>{`${t.colStage}: ${row.stage}`}</span>
        <span data-tone={row.standing === "yours" ? "near" : undefined}>{row.state}</span>
      </span>
      {href !== null && (
        <a className={styles.rowLink} data-tone={row.standing === "yours" ? "primary" : undefined} href={appHref(base, href)}
          aria-label={t.openFor(row.name)} aria-describedby={id}>{t.open}</a>
      )}
    </li>
  );
}
