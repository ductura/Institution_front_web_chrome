"use client";

// The page frame of the teacher's screens: PageFrame (centred title and lead, one 832 px column), then the
// body; loading and failure are the shared PageState. The shell supplies `<main id="sadrzaj">`.
import { PageFrame, PageState } from "@ductura/ui";
import type { ReactNode } from "react";

import { messagesHr as t } from "../../../../../../locales/hr.ts";
import { hostText } from "../../../text";
import styles from "./teacher-frame.module.css";

/** A read of one teacher screen, as the host reads it (`useTeacherRead`). */
export type TeacherRead<T> =
  | { kind: "ready"; value: T }
  | { kind: "signedOut" }
  | { kind: "notTeacher" }
  | { kind: "unavailable" };

/** The legacy heading row (`head()` of the prototype), kept for pages that still lay out their own frame. */
export function PageHead({ title, lead, actions }: { title: string; lead?: string; actions?: ReactNode }) {
  return (
    <div className="pagehead">
      <h1>{title}</h1>
      {actions}
      {lead ? <p className="lede">{lead}</p> : null}
    </div>
  );
}

/** The page's heading in the shared frame (PageFrame, 832 px, centred): title, lead, then the actions and the body. */
export function TeacherFrame({ title, lead, actions, children, align, back, compact }: {
  title: string; lead?: string; actions?: ReactNode; children?: ReactNode; align?: "center" | "start"; back?: { href: string; label: string };
  /** The title at the size of the student's pages. */
  compact?: boolean;
}) {
  const frame = (
    <PageFrame title={title} lede={lead} align={align} back={back}>
      {actions ? <div className={styles.acts} data-align={align === "start" ? "start" : undefined}>{actions}</div> : null}
      {children}
    </PageFrame>
  );
  return compact ? <div className={styles.compact}>{frame}</div> : frame;
}

/** The heading, its lead and one state of a teacher's read. */
export function TeacherPage<T>({ title, lead, loading = hostText.loading, read, retry, unavailable, retryLabel, ready, notice, actions, align, back, compact }: {
  compact?: boolean;
  align?: "center" | "start";
  back?: { href: string; label: string };
  title: string; lead: string; loading?: string; read: TeacherRead<T> | null; retry: () => void;
  unavailable: string; retryLabel: string; ready: (value: T) => ReactNode;
  /** Above the body and kept across a new read (N-01 banner "prekinuto", WEB-2145). */
  notice?: ReactNode;
  /** Under the heading once the read is ready (N-01 "Novi kolegij i zadatak"). */
  actions?: (value: T) => ReactNode;
}) {
  if (read === null || read.kind === "signedOut") {
    return (
      <TeacherFrame compact={compact} back={back} align={align} title={title} lead={lead}>
        {notice}
        <PageState kind="loading" label={read === null ? loading : hostText.signingIn} />
      </TeacherFrame>
    );
  }
  if (read.kind === "notTeacher") {
    return (
      <TeacherFrame compact={compact} back={back} align={align} title={title} lead={lead}>
        <PageState kind="empty" text={t.teacher.signedOut} />
      </TeacherFrame>
    );
  }
  if (read.kind === "unavailable") {
    return (
      <TeacherFrame compact={compact} back={back} align={align} title={title} lead={lead}>
        {notice}
        <PageState kind="error" text={unavailable} retryLabel={retryLabel} onRetry={retry} />
      </TeacherFrame>
    );
  }
  return (
    <TeacherFrame compact={compact} back={back} align={align} title={title} lead={lead} actions={actions?.(read.value)}>
      {notice}
      {ready(read.value)}
    </TeacherFrame>
  );
}