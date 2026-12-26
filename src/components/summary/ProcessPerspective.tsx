"use client";

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { overviewHr as t } from "./ProcessSummaryView.messages.hr";
import styles from "./ProcessSummaryView.module.css";

type View = "student" | "teacher";

/** The perspective is local to this caption. It cannot change the record, session or tools. */
export function ProcessPerspective({ initial, captions, into, children }: {
  /** Where the caption stands when it is not beside the two buttons. */
  into?: HTMLElement | null;
  initial?: View;
  captions: Record<View, string>;
  children?: ReactNode;
}) {
  const [view, setView] = useState<View | "">(initial ?? "");
  const caption = (
    <p aria-live="polite" data-process-caption="">
      {view && <>{captions[view]} </>}{children}
      {view && view !== initial && <> {t.scope}</>}
    </p>
  );
  return (
    <div className={styles.perspective}>
      <div role="group" aria-label={t.perspective}>
        {(["student", "teacher"] as const).map(role => (
          <button type="button" key={role} aria-pressed={view === role}
            onClick={() => setView(!initial && role === view ? "" : role)}>{t[role]}</button>
        ))}
      </div>
      {into ? createPortal(caption, into) : caption}
    </div>
  );
}
