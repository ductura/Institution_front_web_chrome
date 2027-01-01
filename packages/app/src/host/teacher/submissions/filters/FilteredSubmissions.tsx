"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalmFilters, Select } from "@ductura/ui";

import type { SubmittedRow, TeacherSubmissionsPort } from "../../../../../../../src/client/teacher-submissions";
import { LoadAlert } from "../../../states/States";
import { filtersMessages as text } from "./messages.hr";
import type { FilterFacts, ReadFacts, Task } from "./port";
import styles from "./filters.module.css";

export type Filter = "submitted" | "late" | "missing" | "graded";
export type Order = "oldest" | "newest";

/** Submissions of one filter, by the time of the submission; a row without a time goes last in either order. */
export function filterRows(rows: readonly SubmittedRow[], filter: Filter, order: Order, graded: ReadonlySet<string>): SubmittedRow[] {
  const sign = order === "oldest" ? 1 : -1;
  return rows
    .filter((r) => filter === "late" ? r.late === true : filter === "graded" ? r.documentId !== null && graded.has(r.documentId) : true)
    .sort((a, b) => a.requestedMinute === null || b.requestedMinute === null
      ? Number(a.requestedMinute === null) - Number(b.requestedMinute === null)
      : sign * a.requestedMinute.localeCompare(b.requestedMinute));
}

function deadlineLine(dueAt: string): string {
  const due = new Date(dueAt);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", ...options }).format(due);
  const when = `${part({ day: "numeric", month: "long" })} u ${part({ hour: "2-digit", minute: "2-digit" })}`;
  return due.getTime() < Date.now() ? text.deadlinePast(when) : text.deadlineAhead(when);
}

/** NTE-PRD-1: the filters and the order above the list of submissions, which gets a port that already answers with them. */
export default function FilteredSubmissions({ port, assignmentId, names, readFacts, onTask, children }: {
  port: TeacherSubmissionsPort; assignmentId: string; names: Readonly<Record<string, string>>; readFacts: ReadFacts;
  /** Told the assignment once it is read, for the page's heading. */
  onTask?: (task: Task) => void;
  children: (port: TeacherSubmissionsPort, key: string, gradeStates: ReadonlyMap<string, string>) => ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("submitted");
  const [order, setOrder] = useState<Order>("oldest");
  const [attempt, setAttempt] = useState(0);
  const [facts, setFacts] = useState<(FilterFacts & { rows: readonly SubmittedRow[] | null }) | null>(null);

  useEffect(() => {
    let live = true;
    setFacts(null);
    void Promise.all([port.list(assignmentId).catch(() => null), readFacts(assignmentId)]).then(([list, read]) => {
      if (!live) return;
      setFacts({ ...read, rows: list?.kind === "ready" ? list.rows : null });
      if (read.task) onTask?.(read.task);
    });
    return () => { live = false; };
  }, [port, assignmentId, readFacts, onTask, attempt]);

  const graded = facts?.graded ?? null;
  const filtered = useMemo<TeacherSubmissionsPort>(() => ({
    open: (id, studentId) => port.open(id, studentId),
    list: async (id) => {
      const read = await port.list(id);
      return read.kind === "ready" ? { kind: "ready", rows: filterRows(read.rows, filter, order, graded ?? new Set()) } : read;
    },
  }), [port, filter, order, graded]);

  const drafts = facts?.drafts;
  const gradeStates = useMemo(() => new Map(drafts === undefined ? [] : [
    ...[...drafts].map((id) => [id, text.stateGrading] as const), ...[...(graded ?? [])].map((id) => [id, text.graded] as const),
  ]), [drafts, graded]);

  const rows = facts?.rows ?? null;
  const counts: Record<Filter, number | null> = {
    submitted: rows?.length ?? null,
    late: rows === null || rows.some((r) => r.late === null) ? null : rows.filter((r) => r.late === true).length,
    missing: facts?.missing?.length ?? null,
    graded: rows === null || graded === null ? null : filterRows(rows, "graded", order, graded).length,
  };

  let body: ReactNode;
  if (filter === "submitted") body = children(filtered, `submitted-${order}`, gradeStates);
  else if (facts === null) body = <p className="note" role="status">{text.loading}</p>;
  else if ((filter === "missing" ? facts.missing : filter === "graded" ? (graded && rows) : rows) === null) {
    body = <LoadAlert body={text.unavailable} retry={{ label: text.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else if (filter === "missing") {
    body = facts.missing!.length === 0 ? <p className="note">{text.emptyMissing}</p> : (
      <ul className={styles.missing} aria-label={text.missing}>{facts.missing!.map((id, i) => <li key={id}><strong>{names[id] ?? text.unnamed(i + 1)}</strong><span>{text.missing}</span></li>)}</ul>
    );
  } else if (filter === "late" && counts.late === null) body = <p className="note">{text.hiddenLate}</p>;
  else if (counts[filter] === 0) body = <p className="note">{filter === "late" ? text.emptyLate : text.emptyGraded}</p>;
  else body = children(filtered, `${filter}-${order}`, gradeStates);

  const task = facts?.task;
  const handedIn = rows?.length, late = counts.late, missing = counts.missing;
  return (
    <>
      {task && handedIn !== undefined && missing !== null && handedIn + missing > 0 && (
        <div className={styles.progress}>
          <span aria-hidden="true">
            {handedIn - (late ?? 0) > 0 && <i style={{ flex: handedIn - (late ?? 0) }} data-kind="submitted" />}
            {(late ?? 0) > 0 && <i style={{ flex: late! }} data-kind="late" />}
            {missing > 0 && <i style={{ flex: missing }} data-kind="missing" />}
          </span>
          <p className="note">{text.progress(handedIn, handedIn + missing, deadlineLine(task.dueAt))}</p>
        </div>
      )}
      <div role="group" aria-label={text.group} data-testid="predaje-filtri" className={styles.line}>
        <CalmFilters label={text.show} value={filter} onChange={(value) => setFilter(value as Filter)} className={styles.bar}
          filters={(["submitted", "late", "missing", "graded"] as const).map((value) => ({ value, label: text[value], count: counts[value] ?? undefined }))}
          end={<span className={styles.order}>
            <Select label={text.order} value={order} onChange={(e) => setOrder(e.target.value as Order)}
              options={[{ value: "oldest", label: text.oldest }, { value: "newest", label: text.newest }]} />
          </span>} />
      </div>
      {body}
    </>
  );
}
