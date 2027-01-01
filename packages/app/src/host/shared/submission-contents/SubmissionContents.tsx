"use client";

// TEH-54: under one submission of a history, the list of what it was made of. Read only.
import type { UiLocale } from "@ductura/ui";

import { LoadAlert } from "../../states/States";
import { entryOf, type Contents, type ContentsRead, type ContentsState } from "./contents";
import styles from "./contents.module.css";
import { contentsWords } from "./words";

/** One notice for the whole history, when the lists could not be read. */
export function ContentsNotice({ state: { read, retry }, locale = "hr" }: { state: ContentsState; locale?: UiLocale }) {
  const t = contentsWords[locale];
  if (read?.kind === "session-expired") return <p role="alert">{t.expired}</p>;
  return read?.kind === "failed" ? <LoadAlert body={t.failed} retry={{ label: t.retry, onRetry: retry }} /> : null;
}

/** The elements with a name to read: the file's own, or the kind with its place in the list ("Slika 2"). */
function labelled(elements: Contents["elements"]) {
  const seen: Partial<Record<Contents["elements"][number]["kind"], number>> = {};
  return elements.map((element) => ({ ...element, place: (seen[element.kind] = (seen[element.kind] ?? 0) + 1) }));
}

/** Nothing while the list is not read, and for a submission the server did not list (a withdrawn one for the teacher). */
export function SubmissionContents({ read, attempt, revision, locale = "hr" }: {
  read: ContentsRead | null; attempt: number; revision: number; locale?: UiLocale;
}) {
  const t = contentsWords[locale];
  const entry = entryOf(read, attempt, revision);
  if (entry === undefined) return null;
  if (entry.contents === null) return <p className={styles.note}>{t.unknown}</p>;
  const { elements, listSha256 } = entry.contents;
  return (
    <details className={styles.contents} data-testid="submission-contents">
      <summary>{t.summary.replace("{n}", String(elements.length))}</summary>
      <p>{elements.length === 0 ? t.empty : t.lead}</p>
      {elements.length > 0 && (
        <ol role="list">
          {labelled(elements).map(({ kind, name, version, sha256, place }, i) => (
            <li key={i}>
              <span><b>{t[kind]} {name === null ? place : <bdi>{name}</bdi>}</b>, {t.version.replace("{n}", String(version))}</span>
              <code>{sha256}</code>
            </li>
          ))}
        </ol>
      )}
      <p>{t.list}<code>{listSha256}</code></p>
      <p>{t.team}</p>
    </details>
  );
}
