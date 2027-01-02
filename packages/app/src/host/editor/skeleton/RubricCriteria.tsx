"use client";

// E07, EF-31: the assignment's own criteria beside the proposed parts, so the student confirms the skeleton knowing what
// will be looked at. Criteria are not chapter names; they go into the work only as bracketed questions.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { readRubric, type RubricRead } from "../../student/rubric/read";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import styles from "./RubricCriteria.module.css";

/** The assignment's rubric; undefined while it is being read, or when there is no assignment. */
export function useRubric(assignmentId: string | undefined): RubricRead | undefined {
  const [read, setRead] = useState<RubricRead>();
  useEffect(() => {
    if (!assignmentId) return;
    let live = true;
    void readRubric(createApi(), assignmentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [assignmentId]);
  return read;
}

export function RubricCriteria({ read }: { read: RubricRead | undefined }) {
  if (read?.kind === "unavailable" || read?.kind === "signedOut") return <p className={styles.criteria}>{t.criteriaUnavailable}</p>;
  if (read?.kind !== "ok") return null;
  return (
    <div className={styles.criteria}>
      <p>{t.criteriaHeading}</p>
      <ul>{read.criteria.map((criterion) => <li key={criterion.id}>{criterion.title}</li>)}</ul>
    </div>
  );
}
