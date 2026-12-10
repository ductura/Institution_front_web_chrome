"use client";

// WEB-ROK-V2: the faculty's exam periods under „Rokovi”: range, state, kind, a link to the source and the written
// windows under the period. Set apart from the submission deadline by its own heading and a line that says so.
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import { MESSAGES, readExamTerms, termLine, type ExamTerm, type ExamTerms, type ExamTermsCall, type Lang } from "./faculty-exam-terms";
import rows from "./Deadlines.module.css";
import styles from "./Left.module.css";

function Term({ term, lang }: { term: ExamTerm; lang: Lang }) {
  const t = MESSAGES[lang];
  return (
    <li data-exam-term={term.state}>
      {/* ED-PANEL-ROKOVI: the name on its own line; state, kind and the source link on the line under it. */}
      <p className={rows.name}>{termLine(term, lang)}</p>
      <p className={rows.meta}>
        <span>{term.state === "current" ? t.current : t.upcoming}{term.kind !== null && <>, {t.kind[term.kind]}</>}</span>
        <a href={term.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={t.sourceOf(term.name)}>{t.source}</a>
      </p>
      {term.scopeNote !== null && <p className={rows.note}>{term.scopeNote}</p>}
      {term.writtenWindows.length > 0 && (
        <>
          <h4 className={rows.sub}>{t.written}</h4>
          <ul className={styles.list}>
            {term.writtenWindows.map((w) => (
              <li key={`${w.startsOn}:${w.name}`} data-written-window={w.state}>
                <span>{termLine(w, lang)}</span>
                <span className={rows.meta}>
                  <span>{w.state === "current" ? t.current : t.upcoming}{w.scopeNote !== null && <>, {w.scopeNote}</>}</span>
                  <a href={w.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={t.sourceOf(w.name)}>{t.source}</a>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </li>
  );
}

export function FacultyExamTermsView({ terms, lang = "hr" }: { terms: ExamTerms; lang?: Lang }) {
  const t = MESSAGES[lang];
  const body = (() => {
    if (terms.kind === "loading") return <p className={styles.muted}>{t.loading}</p>;
    if (terms.kind === "none") return <p className={styles.muted}>{t.none}</p>;
    if (terms.kind === "signedOut") return <p className={styles.muted}>{t.signedOut}</p>;
    if (terms.kind === "unavailable") return <p className={styles.muted}>{t.unavailable}</p>;
    return (
      <>
        <ul className={styles.list}><Term term={terms.primary} lang={lang} /></ul>
        {terms.alsoCurrent.length > 0 && (
          <>
            <p className={styles.muted}>{t.alsoCurrent}</p>
            <ul className={styles.list}>{terms.alsoCurrent.map((x) => <Term key={`${x.startsOn}:${x.name}`} term={x} lang={lang} />)}</ul>
          </>
        )}
      </>
    );
  })();
  return (
    <div data-faculty-exam-terms="" lang={lang}>
      <h3>{t.heading}</h3>
      <p className={styles.muted}>{t.notSubmission}</p>
      {body}
    </div>
  );
}

const realCall = () => createApi() as unknown as ExamTermsCall;
/** One stable function: a default made inside the component would be new at every render and the effect would read again without end. */
const realRead = () => readExamTerms(realCall());

export function FacultyExamTerms({ read = realRead, lang = "hr" }: { read?: () => Promise<ExamTerms>; lang?: Lang }) {
  const [terms, setTerms] = useState<ExamTerms>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    void read().then((x) => { if (live) setTerms(x); }, () => { if (live) setTerms({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [read]);
  return <FacultyExamTermsView terms={terms} lang={lang} />;
}
