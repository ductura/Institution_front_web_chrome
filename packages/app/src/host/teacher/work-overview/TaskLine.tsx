"use client";

// R-172: on the teacher's "Sažetak procesa", what the figures of "Kako je rad nastao" are about: the assignment, the kind
// of work and the AI rule. Nothing is shown until the assignment is read, and no title is guessed.
import { useEffect, useState } from "react";

import { workFrameMessages as text } from "../n06/messages.hr";
import { useAiRule } from "../n06/use-ai-rule";
import { readWorkContext, type WorkContext } from "../n06/task-context";
import { WORK_TYPES } from "../work/review/model";
import styles from "./overview.module.css";

type Read = (documentId: string) => Promise<WorkContext | null>;

export default function TaskLine({ documentId, read = readWorkContext }: { documentId: string; read?: Read }) {
  const [work, setWork] = useState<Awaited<ReturnType<Read>>>(null);
  useEffect(() => {
    setWork(null);
    let live = true;
    void read(documentId).then((next) => { if (live) setWork(next); });
    return () => { live = false; };
  }, [documentId, read]);
  const rule = useAiRule(work?.assignmentId ?? null);
  const context = work?.context;
  if (!context) return null;
  return <p className={styles.quiet} data-task-line>{text.measuredOn(context.title, WORK_TYPES[context.workType])}{rule && ` ${text.aiRule[rule]}`}</p>;
}
