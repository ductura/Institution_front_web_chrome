"use client";

// ED-POB-156: one button in the left panel; the lists and their items load only when the student opens them.
import { lazy, Suspense, useState } from "react";

import { useLocalEditor } from "../../../../../../../src/components/editor/LocalDocument.tsx";
import { checklistsHr as t } from "./messages.hr";
import styles from "./Checklists.module.css";

const Checklists = lazy(() => import("./Checklists"));

export function ChecklistsMount({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const [open, setOpen] = useState(false);
  if (!editor) return null;
  return <div className={styles.mount}>
    <button type="button" data-bare="" className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>{t.open}</button>
    {open && <Suspense fallback={null}><Checklists editor={editor} workId={workId} /></Suspense>}
  </div>;
}
