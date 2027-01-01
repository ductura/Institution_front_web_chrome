"use client";

// EF-14: the reflection sent beside one submission, for the student and the teacher. Read only.
import type { UiLocale } from "@ductura/ui";

import { LoadAlert } from "../../states/States";
import { threadLine, type Reflection, type ReflectionsState, type Threads } from "./reflections";
import styles from "./reflections.module.css";
import { reflectionWords } from "./words";

/** One notice for the whole history, when the reflections could not be read. */
export function ReflectionNotice({ state: { read, reload }, locale = "hr" }: { state: ReflectionsState; locale?: UiLocale }) {
  const t = reflectionWords[locale];
  if (read?.kind === "session-expired") return <p role="alert">{t.expired}</p>;
  return read?.kind === "failed" ? <LoadAlert body={t.failed} retry={{ label: t.retry, onRetry: reload }} /> : null;
}

/** A linked comment that is not in the list is counted, never guessed; an unread list gives only the count. */
export function SubmissionReflection({ reflection, threads, locale = "hr" }: {
  reflection: Reflection | undefined; threads: Threads; locale?: UiLocale;
}) {
  if (reflection === undefined) return null;
  const t = reflectionWords[locale];
  const { threadIds, text } = reflection;
  const known = Array.isArray(threads) ? threads.filter((thread) => threadIds.includes(thread.id)) : null;
  const gone = known === null ? 0 : threadIds.length - known.length;
  return (
    <div className={styles.reflection} data-testid="submission-reflection">
      <h3>{t.title}</h3>
      <p className={styles.text}>{text}</p>
      {known === null && threadIds.length > 0 && <p className={styles.note}>{t.linkedCount.replace("{n}", String(threadIds.length))}</p>}
      {known !== null && known.length > 0 && (
        <>
          <p className={styles.note}>{t.linked}</p>
          <ul role="list">{known.map((thread) => <li key={thread.id}>{threadLine(thread, t.comment)}</li>)}</ul>
        </>
      )}
      {gone > 0 && <p className={styles.note}>{t.gone.replace("{n}", String(gone))}</p>}
    </div>
  );
}
