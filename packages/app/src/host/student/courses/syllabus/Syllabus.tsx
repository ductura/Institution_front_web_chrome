"use client";

// NF-KOL-SILABUS-WEB: the syllabus of a course on the course's page, read-only for the student over
// student.course-syllabus.get (through the port, src/client). A failure is its own state, never "no syllabus yet".
import { useCallback, useEffect, useState } from "react";

import { Button } from "@ductura/ui";

import { goToSignIn } from "../../../../../../../src/client/api";
import { protoToday } from "../../home/format";
import { hoursText, isBlank, type Syllabus as Doc } from "./model";
import { syllabusPort, type SyllabusPort, type SyllabusRead } from "./port";
import { syllabusText as t } from "./messages.hr";
import own from "../courses.module.css";
import page from "../coursePage.module.css";

const here = () => (typeof window === "undefined" ? "/" : `${window.location.pathname}${window.location.search}`);

function sourceLine(s: Doc): string {
  const at = Date.parse(s.enteredAt);
  const when = Number.isFinite(at) ? protoToday(new Date(at)) : "";
  if (s.source === "isvu_public") return when === "" ? t.sourceIsvuNoDate : t.sourceIsvu.replace("{when}", when);
  const holder = s.enteredByRole === "holder";
  if (when === "") return holder ? t.sourceHolderNoDate : t.sourceTeacherNoDate;
  return (holder ? t.sourceHolder : t.sourceTeacher).replace("{when}", when);
}

function Body({ s }: { s: Doc }) {
  return (
    <>
      {s.summary === null ? null : <div className={page.term}><h3>{t.summary}</h3><p>{s.summary}</p></div>}
      {s.outcomes.length === 0 ? null : (
        <div className={page.term}><h3>{t.outcomes}</h3><ul className={page.lit} data-testid="silabus-ishodi">{s.outcomes.map((o, i) => <li key={i}>{o}</li>)}</ul></div>
      )}
      {s.units.length === 0 ? null : (
        <div className={page.term}>
          <h3>{t.units}</h3>
          <ol className={page.lit} data-testid="silabus-cjeline">
            {s.units.map((u, i) => {
              const facts = [u.week === null ? null : t.week.replace("{n}", String(u.week)), u.hours === null ? null : t.hours.replace("{n}", hoursText(u.hours))].filter((x): x is string => x !== null);
              return <li key={i}><b>{u.title}</b>{facts.length === 0 ? null : <span className={page.muted}>{facts.join(", ")}</span>}{u.description === null ? null : <p>{u.description}</p>}</li>;
            })}
          </ol>
        </div>
      )}
      {s.gradingNote === null ? null : <div className={page.term}><h3>{t.grading}</h3><p>{s.gradingNote}</p></div>}
    </>
  );
}

/** The syllabus of one course for the student; every state of the read has its own answer. */
export function Syllabus({ courseId, port = syllabusPort, onPublished }: { courseId: string; port?: SyllabusPort; onPublished?: (published: boolean) => void }) {
  const [read, setRead] = useState<SyllabusRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void port.read(courseId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [courseId, port, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const doc = read?.kind === "ready" && !isBlank(read.syllabus) ? read.syllabus : null;
  useEffect(() => { onPublished?.(doc !== null); }, [onPublished, doc]);
  return (
    <section className={own.course} aria-labelledby="kolegij-silabus" data-testid="silabus">
      <div className={page.head}>
        <h2 id="kolegij-silabus" className={page.target} tabIndex={-1}>{t.title}</h2>
        {doc === null ? null : <span className={page.muted}>{sourceLine(doc)}</span>}
      </div>
      {read === null ? <p className={own.note} role="status">{t.loading}</p> : null}
      {read?.kind === "none" || (read?.kind === "ready" && doc === null) ? <p className={own.note}>{t.empty}</p> : null}
      {read?.kind === "signedOut" ? (
        <div className={own.center}>
          <p className={own.note} role="alert">{t.signedOut}</p>
          <Button onClick={() => goToSignIn(here())}>{t.signIn}</Button>
        </div>
      ) : null}
      {read?.kind === "forbidden" ? <p className={own.note} role="alert">{t.forbidden}</p> : null}
      {read?.kind === "missing" ? <p className={own.note} role="alert">{t.missing}</p> : null}
      {read?.kind === "unavailable" ? (
        <div><p className={own.note} role="alert">{t.unavailable}</p><Button tone="secondary" onClick={retry}>{t.retry}</Button></div>
      ) : null}
      {doc === null ? null : <Body s={doc} />}
    </section>
  );
}
