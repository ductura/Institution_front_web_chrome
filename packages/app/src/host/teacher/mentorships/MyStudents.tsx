"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Card, Select, TaskCard, TaskCardLink, TaskCardList } from "@ductura/ui";

import { messagesHr } from "../../../../../../locales/hr";
import type { MentoredWork, MentoredWorkType } from "../../../../../../src/components/teacher/mentored-works-read";
import { appHref } from "../../../../../../src/components/shell/nav";
import { overviewText as t } from "./messages.hr";
import { ofType, overviewRows, readOutcome, STANDINGS, type OverviewRow, type WorkProgress } from "./overview-model";
import { readOverview, type OverviewCall } from "./overview-read";

const TYPES: readonly MentoredWorkType[] = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"];
const typeText: Record<string, string> = messagesHr.teacher.assignment.workTypes;

/**
 * NF-6 MK-11: "Moji studenti" on N-16, under the works list. One card per work (DIZ-KARTICE-MOJI-STUDENTI,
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
  if (works.length === 0) return null;

  const outcome = progress === null ? "ok" : readOutcome(progress);
  const retry = <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>;
  const shown = ofType(rows, type);

  return (
    <div data-testid="my-students" data-state={progress === null ? "loading" : outcome}>
      <Card level={2} title={t.title} busy={progress === null}
        error={outcome === "none" ? t.unavailable : outcome === "signedOut" ? t.signedOut : undefined}>
        <p className="note">{t.lead}</p>
        {outcome === "partly" && <p role="status">{t.partly} {retry}</p>}
        <Select label={t.filter} value={type} options={[{ value: "", label: t.filterAll }, ...TYPES.map((value) => ({ value, label: typeText[value] ?? value }))]}
          onChange={(event) => setType(event.currentTarget.value as MentoredWorkType | "")} />
        {progress === null || outcome === "none" || outcome === "signedOut" ? null
          : shown.length === 0 ? <p className="meta">{t.emptyFilter}</p>
            : <TaskCardList label={t.caption}>{shown.map((row) => <StudentCard key={row.key} row={row} base={base} />)}</TaskCardList>}
      </Card>
      {outcome === "none" && <p>{retry}</p>}
      {outcome === "none" || outcome === "signedOut" ? fallback : null}
    </div>
  );
}

/**
 * DIZ-KARTICE-MOJI-STUDENTI: one work as the app's task card: the student as the title, the work, its stage and
 * whose turn it is on the line under it, and the work as its one link (gold when it waits on the mentor).
 */
function StudentCard({ row, base }: { row: OverviewRow; base: string }) {
  const { href } = row;
  const id = `moji-studenti-${row.key}`;
  return (
    <TaskCard as="li" slot={STANDINGS.indexOf(row.standing)} title={row.name} metaId={id}
      meta={<>
        <span>{`${typeText[row.workType] ?? ""} „${row.title}”`}</span>
        <span>{`${t.colStage}: ${row.stage}`}</span>
        {/* What waits on the mentor is warm, as a near deadline; it wraps on a phone where a tag would not. */}
        <span data-tone={row.standing === "yours" ? "near" : undefined}>{row.state}</span>
      </>}
      action={href === null ? undefined : (
        <TaskCardLink href={appHref(base, href)} tone={row.standing === "yours" ? "primary" : "secondary"}
          aria-label={t.openFor(row.name)} aria-describedby={id}>{t.open}</TaskCardLink>
      )} />
  );
}
