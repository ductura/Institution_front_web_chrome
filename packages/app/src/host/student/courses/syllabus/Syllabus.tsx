"use client";

// NF-KOL-SILABUS-WEB: the syllabus of a course on the course's page, read-only for the student over
// student.course-syllabus.get (through the port, src/client). A failure is its own state, never "no syllabus yet".
import { useCallback, useEffect, useState } from "react";

import { Button, hrCount } from "@ductura/ui";

import { LoadAlert } from "../../../states/States";
import { goToSignIn } from "../../../../../../../src/client/api";
import { protoToday } from "../../home/format";
import { hoursText, isBlank, type Syllabus as Doc } from "./model";
import { syllabusPort, type SyllabusPort, type SyllabusRead } from "./port";
import { syllabusText as t } from "./messages.hr";
import look from "../../look/look.module.css";
import sections from "../CourseSections.module.css";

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
    <div className={sections.syllabus}>
      <div>
        {s.summary === null ? null : <div><h3>{t.summary}</h3><p>{s.summary}</p></div>}
        {s.outcomes.length === 0 ? null : <div><h3>{t.outcomes}</h3><ul data-testid="silabus-ishodi">{s.outcomes.map((o, i) => <li key={i}>{o}</li>)}</ul></div>}
        {s.gradingNote === null ? null : <div><h3>{t.grading}</h3><p>{s.gradingNote}</p></div>}
      </div>
      {s.units.length === 0 ? null : (
        <div>
          <h3>{t.units}</h3>
          <ol data-testid="silabus-cjeline">
            {s.units.map((u, i) => {
              const facts = [u.week === null ? null : t.week.replace("{n}", String(u.week)), u.hours === null ? null : Number.isInteger(u.hours) ? hrCount(u.hours, t.hourForms) : t.hours.replace("{n}", hoursText(u.hours))].filter((x): x is string => x !== null);
              return <li key={i}><b>{u.title}</b>{facts.length === 0 ? null : <span>{facts.join(", ")}</span>}{u.description === null ? null : <p>{u.description}</p>}</li>;
            })}
          </ol>
        </div>
      )}
    </div>
  );
}

/** The syllabus of one course for the student; every state of the read has its own answer. */
export function Syllabus({ courseId, port = syllabusPort, onPublished, onEmpty }: {
  courseId: string; port?: SyllabusPort; onPublished?: (published: boolean) => void;
  /** The course has no syllabus yet. A page that takes it says so itself, and nothing is drawn here. */
  onEmpty?: (empty: boolean) => void;
}) {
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
  const empty = read?.kind === "none" || (read?.kind === "ready" && doc === null);
  useEffect(() => { onEmpty?.(empty); }, [onEmpty, empty]);
  const again = read === null && attempt > 0;
  if (doc !== null) {
    return (
      <section className={sections.section} aria-labelledby="kolegij-silabus" data-testid="silabus">
        <div className={sections.head}><h2 id="kolegij-silabus" tabIndex={-1}>{t.title}</h2><span>{sourceLine(doc)}</span></div>
        <Body s={doc} />
      </section>
    );
  }
  if (empty && onEmpty !== undefined) return null;
  // Without a syllabus there is no heading: one line says what is going on with it.
  return (
    <div className={sections.line} data-testid="silabus">
      {read === null && !again ? <p className={look.quiet} role="status">{t.loading}</p> : null}
      {empty ? <p className={look.quiet}>{t.empty}</p> : null}
      {read?.kind === "signedOut" ? (
        <div>
          <p className={look.quiet} role="alert">{t.signedOut}</p>
          <Button tone="secondary" onClick={() => goToSignIn(here())}>{t.signIn}</Button>
        </div>
      ) : null}
      {read?.kind === "forbidden" ? <p className={look.quiet} role="alert">{t.forbidden}</p> : null}
      {read?.kind === "missing" ? <p className={look.quiet} role="alert">{t.missing}</p> : null}
      {read?.kind === "unavailable" || again ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry, busy: again ? t.loading : undefined }} /> : null}
    </div>
  );
}
