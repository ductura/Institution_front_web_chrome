"use client";

// EF-191: the checklist of a practice assignment ("Probni"). A graded work never shows it, and it goes away when
// every step is done.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { createApi } from "@/client/api";

import { practiceOf } from "../../student/courses/model";
import { useEditorRead } from "../left/use-left";
import { doneFirstSteps, type FirstStepKey } from "./first-steps";
import { assistHr } from "./messages.hr";
import styles from "./FirstSteps.module.css";

const t = assistHr.firstSteps;
const KEYS: readonly FirstStepKey[] = ["title", "chapter", "text", "citation"];

/** Only an explicit practice mark counts; a failed read shows nothing. */
function usePractice(assignmentId: string): boolean {
  const [practice, setPractice] = useState(false);
  useEffect(() => {
    let live = true;
    void createApi()("student.assignments.get", { params: undefined, query: undefined, body: undefined }).then((answer) => {
      if (!live || !answer.ok) return;
      const rows = answer.body.courses.flatMap((course) => course.assignments);
      setPractice(rows.some((row) => row.id.toLowerCase() === assignmentId.toLowerCase() && practiceOf(row)));
    }, () => undefined);
    return () => { live = false; };
  }, [assignmentId]);
  return practice;
}

export default function FirstSteps({ assignmentId, editor }: { assignmentId: string; editor: Editor | null }) {
  const practice = usePractice(assignmentId);
  const done = useEditorRead(editor, (e) => [...doneFirstSteps(e.state.doc)].sort().join(" "), null as string | null);
  if (!practice || done === null) return null;
  const has = new Set(done.split(" "));
  if (KEYS.every((key) => has.has(key))) return null;
  return (
    <section className={styles.card} aria-label={t.label} data-first-steps="">
      <span className={styles.label}>{t.label}</span>
      <ul className={styles.list}>
        {KEYS.map((key) => (
          <li key={key} data-done={has.has(key) ? "" : undefined}>
            <span aria-hidden="true">{has.has(key) ? "✓" : "○"}</span>
            <span>{t.steps[key]}<span className={styles.state}>{has.has(key) ? t.done : t.todo}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}
