"use client";

import { createApi } from "../../../../../../src/client/api";
import type { MentorshipCall } from "../../../../../../src/client/mentorship-requests";
import { readMentoredWorks, type MentoredWork, type MentoredWorksCall } from "../../../../../../src/components/teacher/mentored-works-read";
import { readMentorshipRequests } from "../../../../../../src/client/mentorship-requests";
import { type RequestsRead } from "../../../../../../src/components/teacher/MentorshipRequests";
import { appHref } from "../../../../../../src/components/shell/nav";
import { messagesHr as t } from "../../../../../../locales/hr";
import { Button, Card, LinkArrow, PageFrame } from "@ductura/ui";
import styles from "./MentorshipsPage.module.css";
import { Fragment, useMemo, useState } from "react";
import { useHost } from "../../context";
import { useTeacherRead } from "../../pages";
import { teacherShellHr } from "../shell/messages.hr";
import { hostText } from "../../../text";
import { RequestsCard } from "../n16/RequestsCard";
import { WorksList } from "../n16/WorksList";
import KeyDates from "../key-dates/KeyDates";
import { keyDatesPort, type KeyDatesCall } from "../key-dates/contract";
import { keyDatesMessages } from "../key-dates/messages.hr";
import { goToSignIn } from "../../../../../../src/client/api";
import { studentName } from "../../../../../../src/components/teacher/mentored-works-view";
import { mentorshipsOf, roundWorks, startedWorks } from "./model";
import { RoundReview } from "./RoundReview";
import { MyStudents } from "./MyStudents";
import type { OverviewCall } from "./overview-read";
import { OpenMentorshipCard } from "./OpenMentorshipCard";
import type { OpenCall } from "./open-mentorship";
import { ThesisPanel } from "../../thesis/ThesisPanel";
import { WorkPlan } from "./WorkPlan";
import { MentorNotes } from "./MentorNotes";
import type { NotesCall } from "./notes-port";
import { mentorJournalText } from "../practice-journal/messages.hr";
import type { PlanCall } from "./plan-actions";
import type { RecordsRead } from "./AgreedCard";
import { SubstitutionCard } from "./SubstitutionCard";
import type { SubstitutionCall } from "./substitution";

const HREF = "/nastavnik/radovi-uz-mentora";
const requestsCall = () => createApi() as unknown as MentorshipCall;
const worksCall = () => createApi() as unknown as MentoredWorksCall;
const keyDatesCall = () => createApi() as unknown as KeyDatesCall;
const overviewCall = () => createApi() as unknown as OverviewCall;
const openCall = () => createApi() as unknown as OpenCall;
const notesCall = () => createApi() as unknown as NotesCall;
const substitutionsCall = () => createApi() as unknown as SubstitutionCall;

/**
 * N-16 (WEB-1404): the requests of students (approve or decline), "Moji studenti"
 * (the students whose request was approved) and their works. The requests read
 * through the contract client (LOK-WEB-5); a failed read says "unavailable",
 * never "none". After a decision the page reads again. PIL-K-ROKOVI: each mentorship has its
 * key-dates card (mentorship.key-dates.get), read on its own; its failure never hides the page.
 * WEB-NF6-ETAPE (MK-5, MK-6, MK-7): "Novo mentorstvo" (F4-MEN-R01: mentorship.open.post), and per started work its stages,
 * plan writes and what was agreed at the latest consultation, each read on its own.
 * NF-A-MENTOR-ZAMJENA-WEB: "Zamjena mentora" (mentorship.substitution*), read on its own like the cards above.
 * WEB-NF6-PREGLED (MK-11): "Moji studenti" under the works list, what waits on the mentor first.
 */
export default function MentorshipsPage({ requests = requestsCall, works = worksCall, keyDates = keyDatesCall, overview = overviewCall, open = openCall, plan, records, notes = notesCall, substitutions = substitutionsCall }:
  { requests?: () => MentorshipCall; works?: () => MentoredWorksCall; keyDates?: () => KeyDatesCall; overview?: () => OverviewCall;
    open?: () => OpenCall; plan?: () => PlanCall; records?: RecordsRead; notes?: () => NotesCall; substitutions?: () => SubstitutionCall }) {
  const { base } = useHost();
  const datesPort = useMemo(() => keyDatesPort(keyDates), [keyDates]);
  const here = appHref(base, HREF);
  const signedOut = () => goToSignIn(here);
  const [justOpened, setJustOpened] = useState(false);
  const [read, retry] = useTeacherRead<{ asked: RequestsRead; works: MentoredWork[] }>(base, async () => {
    const [list, mentored] = await Promise.all([readMentorshipRequests(requests()), readMentoredWorks(works())]);
    if (mentored.kind === "signedOut") return { kind: "signedOut" };
    if (mentored.kind === "notTeacher") return { kind: "notTeacher" };
    if (mentored.kind !== "ready") return { kind: "unavailable" };
    const asked: RequestsRead = list.kind === "ready" ? { kind: "ready", requests: list.requests } : { kind: "unavailable" };
    return { kind: "ready", value: { asked, works: mentored.works } };
  });
  const mw = t.mentoredWorks;
  const busy = read === null || read.kind === "signedOut";
  return (
    <PageFrame title={mw.title} lede={mw.lead}>
      <div className={styles.stack} aria-busy={busy ? "true" : undefined}>
        {read === null || read.kind === "signedOut" ? <Card title={read === null ? teacherShellHr.loadingMentorships : hostText.signingIn} busy />
          : read.kind === "notTeacher" ? <Card title={mw.title}><p role="status">{t.teacher.signedOut}</p></Card>
          : read.kind === "unavailable" ? (
            <Card title={mw.title}>
              <p role="alert">{mw.unavailable}</p>
              <div><Button onClick={retry}>{mw.retry}</Button></div>
            </Card>
          ) : ready(read.value)}
      </div>
    </PageFrame>
  );

  function ready(value: { asked: RequestsRead; works: MentoredWork[] }) {
    // WEB-V19-DNEVNIK-MENTOR: the way into the practice journals of the mentored students, a quiet link in the heading's row.
    const journalLink = (
      <a className={styles.quietLink} title={mentorJournalText.title} href={appHref(base, "/nastavnik/radovi-uz-mentora/dnevnik-prakse")}
        data-testid="practice-journal-link">{mentorJournalText.linkFromMentorships}<LinkArrow /></a>
    );
    return (
        <>
          {/* One list of the works: "Moji studenti" (stage and turn); the plain list only stands in while it cannot be read. */}
          {value.works.length === 0 ? (
            <Card level={2} center title={mw.empty}><p className="note">{mw.emptyHint}</p></Card>
          ) : <MyStudents works={value.works} call={overview} base={base} journal={journalLink} fallback={<WorksList works={value.works} base={base} />} />}
          {value.works.length === 0 && <p className={styles.quiet}>{journalLink}</p>}
          {/* WEB-NF6-RUNDA (MK-8): "Pregled runde" of each started work. */}
          {roundWorks(value.works).map((w) => (
            <RoundReview key={w.documentId} work={{ documentId: w.documentId, name: w.name, href: appHref(base, w.path) }} />
          ))}
          {mentorshipsOf(value.works).map((m) => (
            <KeyDates key={m.mentorshipId} mentorshipId={m.mentorshipId} port={datesPort} title={keyDatesMessages.forStudent(m.name)} />
          ))}
          {/* MEN-R14 (MEN-38): the mentor's private working notes, one card per mentorship. */}
          {mentorshipsOf(value.works).map((m) => (
            <MentorNotes key={m.mentorshipId} mentorshipId={m.mentorshipId} name={m.name} call={notes} onSignedOut={signedOut} />
          ))}
          <RequestsCard read={value.asked} here={here} call={requests()} onDecided={retry} />
          <OpenMentorshipCard call={open} onOpened={() => { setJustOpened(true); retry(); }} onSignedOut={signedOut} justOpened={justOpened} />
          {/* NF-A-MENTOR-ZAMJENA-WEB: the temporary substitute of the mentor and the works held in a substitution. */}
          <SubstitutionCard call={substitutions} mentorships={mentorshipsOf(value.works)} onSignedOut={signedOut} />
          {startedWorks(value.works).map((work) => (
            <Fragment key={work.documentId}>
              <WorkPlan documentId={work.documentId} name={studentName(work)} title={work.title} base={base}
                onSignedOut={signedOut} plan={plan} records={records} />
              {/* WEB-V16-KOSTUR: the shared "Završni rad" panel of this mentored work. */}
              <ThesisPanel documentId={work.documentId} role="mentor" />
            </Fragment>
          ))}
        </>
    );
  }
}
