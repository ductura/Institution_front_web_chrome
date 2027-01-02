"use client";

import styles from "./LiteratureList.module.css";
import { outsideRule, sourceTypeName, useSourceRule } from "./source-rule";
import { sourceRuleHr as t } from "./source-rule.hr";

const day = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Zagreb" });

/** ED-NOV-16: names the sources of a type the assignment does not allow, with the rule and where it comes from. */
export function SourceRuleWarning({ assignmentId, items, sources }: {
  assignmentId?: string;
  items: readonly { readonly id: string; readonly entry: string }[];
  sources: unknown;
}) {
  const rule = useSourceRule(assignmentId);
  const outside = outsideRule(items, sources, rule);
  if (rule === null || outside.length === 0) return null;
  return <section aria-label={t.title(outside.length)} className={styles.card}>
    <h3>{t.title(outside.length)}</h3>
    <p>{t.allowed(rule.allowedTypes.map(sourceTypeName).join(", "))}</p>
    {rule.note !== null && <p>{t.teacherNote(rule.note)}</p>}
    <ul>{outside.map((item) => <li key={item.id}>{item.entry} ({sourceTypeName(item.type)})</li>)}</ul>
    <p>{t.source(rule.setAt === null ? null : day.format(new Date(rule.setAt)))} {t.notBlocking}</p>
  </section>;
}
