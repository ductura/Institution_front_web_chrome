"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RouteLoading } from "@ductura/ui";

import { LoadAlert } from "../../../states/States";
import { objectionsListHr as t } from "./messages.hr";
import styles from "./prigovori.module.css";
import { readCriterionTitles, readTeacherObjections, type ObjectionsList as Read, type TeacherObjection } from "../../work/rubric/objection-port";
import type { Call } from "../../work/rubric/port";

/** Alphabetical by the student's name, then by criterion: never by anything about the work or the time of writing. */
export function orderRows(rows: readonly TeacherObjection[], nameOf: (studentId: string) => string, titleOf: (id: string | null) => string): readonly TeacherObjection[] {
  return [...rows].sort((a, b) => nameOf(a.studentId).localeCompare(nameOf(b.studentId), "hr")
    || titleOf(a.criterionId).localeCompare(titleOf(b.criterionId), "hr") || a.createdAt.localeCompare(b.createdAt));
}

/**
 * NF-N-PRIGOVOR-WEB: the objections to the assessments of one assignment, on the page of its submissions. The state is
 * said in words; the answer is written in the review of the work, which the link opens (`workHref`).
 */
export default function ObjectionsList({ call, assignmentId, names = {}, workHref, onSignedOut }: {
  call: Call; assignmentId: string; names?: Readonly<Record<string, string>>; workHref?: (documentId: string) => string; onSignedOut?: () => void;
}) {
  const [list, setList] = useState<Read | null>(null);
  const [titles, setTitles] = useState<ReadonlyMap<string, string>>(new Map());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const load = useCallback(async () => {
    const [result, names2] = await Promise.all([readTeacherObjections(call, assignmentId), readCriterionTitles(call, assignmentId)]);
    if (!alive.current) return;
    if (result.kind === "signedOut") onSignedOut?.();
    setTitles(names2);
    setList(result);
  }, [call, assignmentId, onSignedOut]);
  useEffect(() => { setList(null); void load(); }, [load]);

  const head = <><h2>{t.heading}</h2><p className={styles.lead}>{t.lead}</p></>;
  if (list === null) return <section className={styles.section} aria-label={t.heading}>{head}<RouteLoading label={t.loading} /></section>;
  if (list.kind === "signedOut") return null;
  if (list.kind !== "ready") {
    return <section className={styles.section} aria-label={t.heading}>{head}<div data-testid="prigovori-stanje">
      {list.kind === "unavailable" ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { setList(null); void load(); } }} />
        : <p role="status">{t[list.kind]}</p>}</div></section>;
  }
  const nameOf = (studentId: string) => names[studentId] ?? "";
  const titleOf = (id: string | null) => (id === null ? t.wholeAssessment : titles.get(id) ?? t.unknownCriterion);
  const rows = orderRows(list.objections, nameOf, titleOf);
  // A student without a name gets a neutral label by the order of the list, never the id.
  const label = new Map<string, string>();
  for (const o of rows) if (!label.has(o.studentId)) label.set(o.studentId, names[o.studentId] ?? `Student ${label.size + 1}`);
  return <section className={styles.section} aria-label={t.heading} data-testid="prigovori-predaje">
    {head}
    {rows.length === 0 ? <p data-testid="prigovori-nema">{t.none}</p> : <ul>{rows.map((o) => <li key={o.id} data-testid="prigovori-red">
      <strong>{label.get(o.studentId)}</strong>
      <p>{titleOf(o.criterionId)}</p>
      <p style={{ whiteSpace: "pre-wrap" }}>{o.text}</p>
      <p data-testid="prigovori-stanje-reda">{`${t.stateLabel}: ${t.states[o.state]}.`}</p>
      {workHref !== undefined && <a href={workHref(o.documentId)}>{o.state === "received" ? t.answerLink : t.viewLink}</a>}
    </li>)}</ul>}
  </section>;
}
