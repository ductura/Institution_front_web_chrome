"use client";

import { LinkArrow } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { useHost } from "../../context";
import { homeText } from "../home/messages.hr";
import { flatRows } from "../home/model";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { DeadlinesExport } from "./DeadlinesExport";
import styles from "./DeadlinesExport.module.css";
import { deadlinesCalendarText as t } from "./messages.hr";

/**
 * Student: "Rokovi u kalendar", in the rail's "Ostalo": the export of the open deadlines (DeadlinesExport) over the
 * read of the student's works. Loading, signed out, denied and unavailable are
 * four different states; the unavailable one asks again with a real re-read.
 */
export default function DeadlinesCalendarPage() {
  const { base } = useHost();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readMyWorks(withMentoredAssignments(createApi())).then((result) => {
      if (live) setRead(result);
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  let body: ReactNode;
  if (read === null) body = <ListSkeleton label={homeText.loading} />;
  else if (read.kind === "signedOut") {
    body = (
      <>
        <p role="status">{homeText.signedOut}</p>
        <p className={look.para}><a className={`${look.btn} ${look.main}`} href={signInHref(appHref(base, "/student/rokovi-u-kalendar"))}>{homeText.signIn}</a></p>
      </>
    );
  } else if (read.kind === "denied") return <StudentDenied base={base} />;
  else if (read.kind === "unavailable") {
    body = <LoadAlert title={homeText.errorHeading} body={homeText.errorBody} retry={{ label: homeText.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else body = <DeadlinesExport rows={flatRows(read.courses, read.states, null)} />;

  return (
    <div className={styles.page}>
      <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, "/student/moji-zadaci"), label: t.back }}
        actions={read?.kind === "ready" ? (
          <>
            <span className={styles.ways}>
              <a className={styles.way} href={appHref(base, "/profil#postavke-kalendar")}>{t.subscribe}<LinkArrow /></a>
              <a className={styles.way} href={appHref(base, "/student/moj-tjedan")}>{t.week}<LinkArrow /></a>
            </span>
          </>
        ) : null}>
        {read?.kind === "ready" ? body : <div className={look.state}>{body}</div>}
      </LookPage>
    </div>
  );
}
