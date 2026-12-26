"use client";

import { useState, type ReactNode } from "react";

import { overviewHr as t } from "./ProcessSummaryView.messages.hr";
import styles from "./ProcessSummaryView.module.css";

type View = "student" | "teacher";

/** The perspective is local to this caption. It cannot change the record, session or tools. */
export function ProcessPerspective({ initial, captions, children }: {
  initial?: View;
  captions: Record<View, string>;
  children?: ReactNode;
}) {
  const [view, setView] = useState<View | "">(initial ?? "");
  return (
    <div className={styles.perspective}>
      <div role="group" aria-label={t.perspective}>
        {(["student", "teacher"] as const).map(role => (
          <button type="button" key={role} aria-pressed={view === role}
            onClick={() => setView(!initial && role === view ? "" : role)}>{t[role]}</button>
        ))}
      </div>
      <p aria-live="polite">
        {view && <>{captions[view]} </>}{children}
        {view && view !== initial && <> {t.scope}</>}
      </p>
    </div>
  );
}
