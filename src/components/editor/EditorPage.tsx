"use client";

import type { ReactNode } from "react";

import { messagesHr as t } from "../../lib/i18n/messages.hr";
import { useSheetTheme } from "../shell/useSheetTheme";

import { EditorShellFrame } from "./layout/EditorShell";
import { StudentMasthead, type StudentByline } from "./layout-prefs/StudentMasthead";
import manuscript from "./layout-prefs/StudentManuscript.module.css";

import styles from "./EditorPage.module.css";

/**
 * The editor page (WEB-14, VIZ-E1, E§1): the prototype's frame (48 px top bar, tools,
 * stage, 30 px status bar), one sheet
 * of paper up to 820 px wide with the work's title, and the status bar below.
 * `children` is what the sheet holds (the editor, or why there is none);
 * `status` is the StatusBar; `toolbar`, when the editor is mounted, sits
 * above the sheet (WEB-15), outside it, so it never scrolls away with the text.
 * `topBar` (WEB-23, S: E-7) takes the place of the course line; the sheet
 * carries the page's sheet theme, which the top bar switches.
 */
export default function EditorPage({
  course,
  title,
  status,
  toolbar = null,
  topBar = null,
  aside,
  banner = null,
  heading = true,
  studentPreview,
  stand = null,
  children,
}: {
  course: string | null;
  title: string | null;
  status: ReactNode;
  toolbar?: ReactNode;
  topBar?: ReactNode;
  aside?: ReactNode;
  /** A note above the sheet, in the canvas (prototype `.ed-banner`: offline, submitted). */
  banner?: ReactNode;
  /** Text assignments can show their cover before the student requests a work. */
  studentPreview?: StudentByline;
  /** Whether to draw the sheet title. */
  heading?: boolean;
  /** When given, shown in the canvas in place of the sheet (the work could not be opened, or is loading). */
  stand?: ReactNode;
  children: ReactNode;
}) {
  const theme = useSheetTheme();
  return (
    <EditorShellFrame
      className={studentPreview ? manuscript.frame : undefined}
      header={topBar ?? <p className={styles.context}>{course !== null && title !== null ? `${course} / ${title}` : t.workspace.title}</p>}
      tools={toolbar}
      status={status}
    >
      {banner}
      {stand ?? (
        <article className={`sheet ${styles.sheet}${studentPreview ? ` ${manuscript.paper}` : ""}`} data-sheet-theme={theme} aria-label={t.workspace.documentLabel}>
          {heading && (studentPreview
            ? <StudentMasthead {...studentPreview} title={title ?? t.workspace.documentUntitled} />
            : <h1 className={styles.title}>{title ?? t.workspace.documentUntitled}</h1>)}
          {children}
        </article>
      )}
      {aside}
    </EditorShellFrame>
  );
}

/** A line on the sheet in place of the editor: why there is nothing to write into. */
export function SheetNote({ children }: { children: ReactNode }) {
  return <p className={styles.note} role="note">{children}</p>;
}

/**
 * S-07 (E4, E5): a read that failed. One role=alert frame, 1 px edge and text in the error
 * colour, radius 4, no fill; the way out ("Pokušaj ponovno", a button) goes under it, not inside.
 */
export function SheetAlert({ children, announce = true }: { children: ReactNode; announce?: boolean }) {
  // `announce` is false where an outer element already carries role=alert (E5), so it is announced once.
  return <div className={styles.alertFrame} role={announce ? "alert" : undefined}>{children}</div>;
}

/** "Pokušaj ponovno" under a SheetAlert: an underlined accent link that reads again. */
export function SheetRetry({ label, onRetry }: { label: string; onRetry: () => void }) {
  return <p className={styles.retry}><button type="button" className={styles.retryLink} onClick={onRetry}>{label}</button></p>;
}
