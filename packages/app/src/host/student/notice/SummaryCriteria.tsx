"use client";

import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { useLocale } from "../../../i18n";
import { defaultExerciseCriteria } from "../../exercise-rubric/publication";
import { readRubric, type RubricRead } from "../rubric/read";
import styles from "./Notice.module.css";
import { summaryText as t } from "./messages.hr";

/** OC-311: the criteria names beside the deadline and the length; the levels stay with the work. Nothing until the read ends. */
export function SummaryCriteria({ assignmentId }: { assignmentId: string }) {
  const { exerciseRubricDefaults } = useLocale().app;
  const [read, setRead] = useState<RubricRead | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readRubric(createApi(), assignmentId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [assignmentId]);
  // A lost session is the page's to handle; a missing assignment has no criteria to speak of.
  if (read === null || read.kind === "signedOut" || read.kind === "notFound") return null;
  // Version 0 is the built-in criteria: the server sends message keys, so the names come from the app (as in RubricCard).
  const builtIns = read.kind === "ok" && read.version === 0 ? defaultExerciseCriteria(exerciseRubricDefaults) : [];
  const value = read.kind === "ok"
    ? read.criteria.map((c) => builtIns.find((b) => b.id === c.id)?.title ?? c.title).join(", ")
    : read.kind === "empty" ? t.criteriaNone : t.criteriaUnavailable;
  return (
    <p data-testid="summary-criteria">
      <span className={styles.name}>{t.criteria}</span> {value}
    </p>
  );
}
