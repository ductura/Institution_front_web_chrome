"use client";

import { useEffect, useState } from "react";
import { PageFrame, PageState } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { createApi, signInHref } from "../../../../../../src/client/api.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";

import { LoadAlert } from "../../states/States";
import { StudentDenied } from "../read/denied";
import { readMyWorks, type WorksRead } from "../read/works.ts";
import { useHost } from "../../context";
import { DeadlinesExport } from "../home/DeadlinesExport";
import { homeText } from "../home/messages.hr";
import { flatRows } from "../home/model";
import { deadlinesCalendarText as t } from "./messages.hr";

/**
 * Student: "Rokovi u kalendar", in the rail's "Ostalo". The same export as under "Moji zadaci" on the home
 * (DeadlinesExport), over the same read of the student's works. Loading, signed out, denied and unavailable are
 * four different states; the unavailable one asks again with a real re-read.
 */
export default function DeadlinesCalendarPage() {
  const { base } = useHost();
  const [read, setRead] = useState<WorksRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readMyWorks(withMentoredAssignments(createApi()) as unknown as Parameters<typeof readMyWorks>[0]).then((result) => {
      if (live) setRead(result);
    });
    return () => {
      live = false;
    };
  }, [attempt]);

  let body;
  if (read === null) {
    body = <PageState kind="loading" label={homeText.loading} />;
  } else if (read.kind === "signedOut") {
    body = (
      <div>
        <p role="status">{homeText.signedOut}</p>
        <p><a className="btn" href={signInHref(appHref(base, "/student/rokovi-u-kalendar"))}>{homeText.signIn}</a></p>
      </div>
    );
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind === "unavailable") {
    body = <LoadAlert title={homeText.errorHeading} body={homeText.errorBody} retry={{ label: homeText.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  } else body = (
    <>
      <DeadlinesExport rows={flatRows(read.courses, read.states, null)} />
      <p><a href={appHref(base, "/student/moj-tjedan")}>{t.week}</a></p>
    </>
  );

  return (
    <PageFrame title={t.title} lede={t.lead} back={{ href: appHref(base, "/student/moji-zadaci"), label: t.back }}>
      {body}
    </PageFrame>
  );
}
