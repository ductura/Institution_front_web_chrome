"use client";

// E07: the assignment's own criteria beside the proposed parts, so the student confirms the skeleton knowing what will be
// looked at. Read only: criteria are not chapter names and nothing of them goes into the work.
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { readRubric, type RubricRead } from "../../student/rubric/read";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import styles from "./RubricCriteria.module.css";

export function RubricCriteria({ assignmentId }: { assignmentId: string }) {
  const [read, setRead] = useState<RubricRead>();
  useEffect(() => {
    let live = true;
    void readRubric(createApi(), assignmentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [assignmentId]);
  if (read?.kind === "unavailable" || read?.kind === "signedOut") return <p className={styles.criteria}>{t.criteriaUnavailable}</p>;
  if (read?.kind !== "ok") return null;
  return (
    <div className={styles.criteria}>
      <p>{t.criteriaHeading}</p>
      <ul>{read.criteria.map((criterion) => <li key={criterion.id}>{criterion.title}</li>)}</ul>
    </div>
  );
}
