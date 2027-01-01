"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Card, LinkArrow, Select } from "@ductura/ui";

import { messagesHr } from "../../../../../../locales/hr";
import type { MentoredWork, MentoredWorkType } from "../../../../../../src/components/teacher/mentored-works-read";
import { appHref } from "../../../../../../src/components/shell/nav";
import { overviewText as t } from "./messages.hr";
import { useIdlePrefetch } from "../shell/useIdlePrefetch";
import { ofType, overviewRows, readOutcome, type OverviewRow, type WorkProgress } from "./overview-model";
import styles from "./MentorshipsPage.module.css";
import { readOverview, type OverviewCall } from "./overview-read";

const TYPES: readonly MentoredWorkType[] = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"];
const typeText: Record<string, string> = messagesHr.teacher.assignment.workTypes;

/**
 * NF-6 MK-11: "Moji studenti" on N-16, under the works list. One row per work (DIZ-KARTICE-MOJI-STUDENTI,
 * the student, the work, its stage and its state), "čeka Vas" first. It reads on its own: while it
 * loads or when it fails the works list above stays, and a failure says so with a retry. `now` is for tests.
 */
export function MyStudents({ works, call, base, now = Date.now, fallback }:
  { works: readonly MentoredWork[]; call: () => OverviewCall; base: string; now?: () => number;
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
  const shown = ofType(rows, type);
  // The mentor's likely next work: the first shown one that waits for them.
  const next = shown.find((row) => row.standing === "yours" && row.href !== null)?.href;
  useIdlePrefetch(next ? appHref(base, next) : undefined);
  if (works.length === 0) return null;

  const outcome = progress === null ? "ok" : readOutcome(progress);
  const retry = <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>;

  return (
    <div className={styles.mine} data-testid="my-students" data-appearance-block="mentees" data-appearance-element="mentor-students" data-state={progress === null ? "loading" : outcome}>
      <Card level={2} title={t.title} busy={progress === null}
        error={outcome === "none" ? t.unavailable : outcome === "signedOut" ? t.signedOut : undefined}>

        {outcome === "partly" && <p role="status">{t.partly} {retry}</p>}
        <div className={styles.filter}>
          <p>{t.lead}</p>
          <Select label={t.filter} value={type} options={[{ value: "", label: t.filterAll }, ...TYPES.map((value) => ({ value, label: typeText[value] ?? value }))]}
          onChange={(event) => setType(event.currentTarget.value as MentoredWorkType | "")} />
        </div>
        {progress === null || outcome === "none" || outcome === "signedOut" ? null
          : shown.length === 0 ? <p className="meta">{t.emptyFilter}</p>
            : <ul className={styles.rows} aria-label={t.caption}>{shown.map((row) => <StudentRow key={row.key} row={row} base={base} />)}</ul>}
      </Card>
      {outcome === "none" && <p>{retry}</p>}
      {outcome === "none" || outcome === "signedOut" ? fallback : null}
    </div>
  );
}

/** Keep a work directly reachable after the filter, including for keyboard navigation. */
function StudentRow({ row, base }: { row: OverviewRow; base: string }) {
  const id = `moji-studenti-${row.key}`;
  return (
    <li className={styles.student}>
      <div>
        <h3>{row.name}</h3>
        <div className={styles.meta} id={id}>
          <span>{`${typeText[row.workType] ?? ""} „${row.title}”`}</span>
          <span>{`${t.colStage}: ${row.stage}`}</span>
          <span data-tone={row.standing === "yours" ? "near" : undefined}>{row.state}</span>
        </div>
      </div>
      {row.href !== null && <a className={styles.open} href={appHref(base, row.href)}
        aria-label={t.openFor(row.name)} aria-describedby={id}>{t.open}<LinkArrow /></a>}
    </li>
  );
}
