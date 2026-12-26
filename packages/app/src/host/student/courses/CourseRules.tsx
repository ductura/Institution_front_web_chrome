"use client";

// How the course is passed: the points as one bar with the pass mark, the elements in a table, the terms and the grades.
import { DataTable, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef } from "react";

import { protoToday } from "../home/format";
import look from "../look/look.module.css";
import { numberHr, pointsTotal, thresholdLabel, whenLabel, type PassingElement, type PassingRules } from "./courseRead";
import { coursePageText as t } from "./messages.hr";
import styles from "./CourseSections.module.css";

const dayOf = (iso: string): string => { const at = Date.parse(iso); return Number.isFinite(at) ? protoToday(new Date(at)) : ""; };

type Share = { readonly value: number; readonly name: string };
/** What the bar shows: the points when every element has them, else the shares when those are whole; null leaves the bar out. */
export function sharesOf(rules: PassingRules): { parts: Share[]; total: number; percent: boolean; pass: number | null } | null {
  const { elements, passThreshold: pass } = rules;
  if (elements.length < 2) return null;
  const percent = pointsTotal(elements) === null;
  const values = elements.map((e) => (percent ? e.sharePercent : e.points));
  if (values.some((v) => v === null || v <= 0)) return null;
  const total = (values as number[]).reduce((sum, v) => sum + v, 0);
  if (percent && Math.abs(total - 100) > 0.01) return null;
  const at = pass === null ? null : pass.unit === "percent" ? pass.value / 100 : percent ? null : pass.value / total;
  return { total, percent, pass: at !== null && at > 0 && at <= 1 ? at : null, parts: elements.map((e, i) => ({ value: values[i] as number, name: e.name ?? t.element })) };
}

/** A picture of the table below it, so assistive technology reads the table only. */
function Bar({ rules }: { rules: PassingRules }) {
  const box = useRef<HTMLDivElement>(null);
  const shares = sharesOf(rules);
  useEffect(() => {
    if (box.current === null || shares === null) return;
    box.current.querySelectorAll<HTMLElement>("[data-part]").forEach((node, i) => node.style.setProperty("flex-grow", String(shares.parts[i]?.value ?? 0)));
    box.current.querySelector<HTMLElement>("[data-pass]")?.style.setProperty("left", `${(shares.pass ?? 0) * 100}%`);
  });
  if (shares === null) return null;
  return (
    <div className={styles.points} ref={box} aria-hidden="true">
      {shares.pass === null ? null : <span className={styles.pass} data-pass=""><span>{t.toPass.replace("{v}", thresholdLabel(rules.passThreshold!))}</span></span>}
      <div>{shares.parts.map((part, i) => <span key={i} data-part=""><b>{numberHr(part.value)}{shares.percent ? " %" : ""}</b><small>{part.name}</small></span>)}</div>
    </div>
  );
}

type Row = PassingElement & { readonly key: string };
const COLUMNS: readonly (DataTableColumn<Row> & { readonly given: (e: PassingElement) => boolean })[] = [
  { id: "element", header: t.element, rowHeader: true, cell: (e) => e.name ?? t.element, given: () => true },
  { id: "points", header: t.columns.points, mobileSummaryLabel: t.columns.points, numeric: true, cell: (e) => (e.points === null ? t.columns.none : numberHr(e.points)), given: (e) => e.points !== null },
  { id: "share", header: t.columns.share, mobileSummaryLabel: t.columns.share, numeric: true, cell: (e) => (e.sharePercent === null ? t.columns.none : `${numberHr(e.sharePercent)} %`), given: (e) => e.sharePercent !== null },
  { id: "threshold", header: t.columns.threshold, numeric: true, cell: (e) => (e.threshold === null ? t.noThreshold : thresholdLabel(e.threshold)), given: (e) => e.threshold !== null },
  { id: "when", header: t.columns.when, cell: (e) => whenLabel(e) ?? t.columns.none, given: (e) => whenLabel(e) !== null },
];

export function CourseRules({ rules, slot }: { rules: PassingRules | null; slot: number }) {
  const heading = <h2 id="kolegij-polaganje" tabIndex={-1}>{t.passing}</h2>;
  if (rules === null) {
    return <section className={styles.section} aria-labelledby="kolegij-polaganje"><div className={styles.head}>{heading}</div><p className={look.quiet}>{t.passingEmpty}</p></section>;
  }
  const columns = COLUMNS.filter((column) => rules.elements.some(column.given));
  const total = pointsTotal(rules.elements);
  const sum = [total === null ? null : `${t.total} ${numberHr(total)}`, rules.passThreshold === null ? null : t.toPass.replace("{v}", thresholdLabel(rules.passThreshold))].filter((x): x is string => x !== null);
  const who = rules.enteredByRole === null ? null : t.enteredBy[rules.enteredByRole];
  const when = rules.enteredAt === null ? "" : dayOf(rules.enteredAt);
  const entered = who === null ? null : (when === "" ? t.entered : t.enteredAt.replace("{when}", when)).replace("{who}", who);
  const terms = ([[t.signature, rules.signatureCondition], [t.exam, rules.examCondition], [t.validity, rules.partialValidity]] as const).filter(([, text]) => text !== null);
  return (
    <section className={styles.section} aria-labelledby="kolegij-polaganje" data-slot={slot}>
      <div className={styles.head}>{heading}{entered === null ? null : <span>{entered}</span>}</div>
      <Bar rules={rules} />
      {rules.elements.length === 0 ? null : (
        <div className={styles.table}>
          <DataTable caption={<span className={look.sr}>{t.elements}</span>} empty={t.passingEmpty}
            columns={columns} summaryColumn={columns.find((column) => column.id === "points" || column.id === "share")?.id ?? "when"}
            rows={rules.elements.map((e, i) => ({ ...e, key: String(i) }))} rowKey={(row) => row.key} />
        </div>
      )}
      {sum.length === 0 ? null : <p className={styles.sum}>{sum.join(", ")}</p>}
      {terms.length === 0 ? null : <div className={styles.terms}>{terms.map(([name, text]) => <div key={name}><h3>{name}</h3><p>{text}</p></div>)}</div>}
      {rules.gradeScale.length === 0 ? null : (
        <div className={styles.grades}>
          <h3 id="kolegij-ocjene">{t.grades}</h3>
          <ul aria-labelledby="kolegij-ocjene">
            {rules.gradeScale.map((g) => (
              <li key={g.grade}><b>{t.gradeNames[g.grade]}</b>{g.minPoints === null ? null : <span>{t.from.replace("{n}", numberHr(g.minPoints))}</span>}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
