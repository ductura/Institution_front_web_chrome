"use client";

// NF-A-MENTOR-ZAMJENA-WEB: the student sees who substitutes the mentor and for which period (mentorship.substitutions.get,
// the rows the student has a part in; the server tells the student only of a confirmed substitution). Read on its own: a
// failure says "unavailable" and never hides the page it stands on.
import { useEffect, useState } from "react";
import { Button, Tag } from "@ductura/ui";

import { substitutionText as t } from "./messages.hr";
import styles from "./StudentSubstitutes.module.css";
import { asStudent, fullName, periodText, readSubstitutions, type SubstitutionCall, type SubstitutionsRead } from "./substitution";

export function StudentSubstitutes({ call, onSignedOut }: { call: () => SubstitutionCall; onSignedOut?: () => void }) {
  const [read, setRead] = useState<SubstitutionsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void readSubstitutions(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") onSignedOut?.();
      setRead(result);
    });
    return () => { live = false; };
    // `call` is stable per mount; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const items = read?.kind === "ready" ? asStudent(read.items) : [];
  return (
    <section aria-labelledby="zamjene-mentora" className={styles.substitutes}>
      <h2 id="zamjene-mentora">{t.student.title}</h2>
      {read === null && <p role="status">{t.loading}</p>}
      {(read?.kind === "unavailable" || read?.kind === "signedOut") && (
        <>
          <p role="alert">{read.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
          <p><Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
        </>
      )}
      {read?.kind === "ready" && (items.length === 0 ? <p>{t.student.empty}</p> : (
        <>
          <p>{t.student.lead}</p>
          <ul>
            {items.map((item) => (
              <li key={item.substitutionId} data-testid="substitution-student">
                <strong>{t.student.row(fullName(item.substituteName) ?? t.mine.unnamedTeacher, fullName(item.mentorName) ?? t.student.unnamedMentor)}</strong>{" "}
                <Tag tone={item.status === "active" ? "accent" : "neutral"}>{t.states[item.status]}</Tag>
                <span className={styles.period}>{t.student.period(periodText(item.startsAt, item.endsAt))}</span>
              </li>
            ))}
          </ul>
        </>
      ))}
    </section>
  );
}
