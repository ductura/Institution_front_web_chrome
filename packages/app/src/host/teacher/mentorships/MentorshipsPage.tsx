"use client";

import step from "../n04/FirstStep.module.css";

import { createApi } from "../../../../../../src/client/api";
import type { MentorshipCall } from "../../../../../../src/client/mentorship-requests";
import { readMentoredWorks, type MentoredWork, type MentoredWorksCall } from "../../../../../../src/components/teacher/mentored-works-read";
import { readMentorshipRequests } from "../../../../../../src/client/mentorship-requests";
import type { DecisionNote, RequestsRead } from "../../../../../../src/components/teacher/MentorshipRequests";
import { appHref } from "../../../../../../src/components/shell/nav";
import { messagesHr as t } from "../../../../../../locales/hr";
import { Button, CalmFilters, Card, LinkArrow, PageFrame, PageState } from "@ductura/ui";
import { mentorPlanText, substitutionText } from "./messages.hr";
import styles from "./MentorshipsPage.module.css";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useHost } from "../../context";
import { shellSession } from "../../shell-session";
import { useTeacherRead } from "../../pages";
import { teacherShellHr } from "../shell/messages.hr";
import { hostText } from "../../../text";
import { RequestsCard } from "../n16/RequestsCard";
import { WorksList } from "../n16/WorksList";
import KeyDates from "../key-dates/KeyDates";
import { keyDatesPort, type KeyDatesCall } from "../key-dates/contract";
import { keyDatesMessages } from "../key-dates/messages.hr";
import { goToSignIn } from "../../../../../../src/client/api";
import { watchSessionEnd, type SessionWatch } from "../../../../../../src/client/session-end";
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
const requestsCall = () => createApi();
const worksCall = () => createApi();
const keyDatesCall = () => createApi();
const overviewCall = () => createApi();
const openCall = () => createApi();
const notesCall = () => createApi();
const substitutionsCall = () => createApi();

const actions = [
  ["zahtjevi", "Zahtjevi"],
  ["novo-mentorstvo", mentorPlanText.open.title],
  ["zamjena", substitutionText.title],
] as const;
type Action = (typeof actions)[number][0];

/** Read each collection on first use. Closing a panel must not discard a note or an unfinished plan. */
function Collection({ block, label, children }: { block: "dates" | "rounds" | "plan" | "notes"; label: string; children: ReactNode }) {
  const [visited, setVisited] = useState(false);
  return (
    <details data-appearance-block={block} data-appearance-element={"mentor-"+block} className={styles.collection} onToggle={(event) => { if (event.currentTarget.open) setVisited(true); }}>
      <summary>{label}</summary>
      {visited && <div className={styles.collectionBody}>{children}</div>}
    </details>
  );
}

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
  // The page leaves the screen once its session ended, also by a sign-out in another tab (as N-06 does).
  const [ended, setEnded] = useState(false);
  const watch = useRef<SessionWatch | null>(null);
  useLayoutEffect(() => {
    const listener = watchSessionEnd(shellSession(), () => setEnded(true));
    watch.current = listener;
    return () => { watch.current = null; listener.close(); };
  }, []);
  const current = useCallback(() => watch.current?.ended() === false, []);
  const views = useRef<HTMLElement>(null);
  const [active, setActive] = useState<Action | null>(null);
  useEffect(() => {
    const readHash = () => setActive(actions.find(([id]) => location.hash === "#" + id)?.[0] ?? null);
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  const [justOpened, setJustOpened] = useState(false);
  // Held above the read, like `justOpened`: a decision reads the page again and takes the card down.
  const [decision, setDecision] = useState<DecisionNote | null>(null);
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
  if (ended) return <PageFrame title={mw.title}><PageState kind="empty" text={t.liveView.connection.signedOut} /></PageFrame>;
  return (
    <div className={styles.page}><PageFrame title={mw.title} align="start">
      <div className={styles.stack} aria-busy={busy ? "true" : undefined}>
        {read === null || read.kind === "signedOut" ? <Card title={read === null ? teacherShellHr.loadingMentorships : hostText.signingIn} busy />
          : read.kind === "notTeacher" ? <Card title={mw.title}><p role="status">{t.teacher.signedOut}</p></Card>
          : read.kind === "unavailable" ? (
            <Card title={mw.title}>
              {decision !== null && <p role={decision.tone === "alert" ? "alert" : "status"}>{decision.text}</p>}
              <p role="alert">{mw.unavailable}</p>
              <div><Button onClick={retry}>{mw.retry}</Button></div>
            </Card>
          ) : ready(read.value)}
      </div>
    </PageFrame></div>
  );

  function ready(value: { asked: RequestsRead; works: MentoredWork[] }) {
    const people = mentorshipsOf(value.works);
    const rounds = roundWorks(value.works);
    const started = startedWorks(value.works);
    return (
      <>
        <nav className={styles.shortcuts} aria-label="Mentorstvo" ref={views}>
          <CalmFilters label="Prikaz mentorstva" value={active === "zahtjevi" ? "zahtjevi" : "studenti"}
            onChange={(value) => setActive(value === "zahtjevi" ? "zahtjevi" : null)}
            filters={[{ value: "studenti", label: "Moji studenti" }, { value: "zahtjevi", label: "Zahtjevi",
              // Zero and an unread list show no number.
              count: value.asked.kind === "ready" && value.asked.requests.length > 0 ? value.asked.requests.length : undefined }]}
            end={<a className={styles.journalLink} href={appHref(base, "/nastavnik/radovi-uz-mentora/dnevnik-prakse")} data-testid="practice-journal-link">
              {mentorJournalText.linkFromMentorships} <LinkArrow />
            </a>} />
        </nav>
        <div className={styles.destination} id="zahtjevi" hidden={active !== "zahtjevi" && value.asked.kind === "ready"}>
          <RequestsCard read={value.asked} here={here} call={requests()} note={decision} onNote={setDecision}
            onDecided={retry} onRetry={retry} />
        </div>
        <div id="studenti" className={styles.students} hidden={active === "zahtjevi"}>
          <div className={styles.actions}>
            {actions.map(([id, label]) => id !== "zahtjevi" && (
              <button type="button" key={id} aria-controls={id} aria-expanded={active === id}
                onClick={() => setActive(active === id ? null : id)}>{label}</button>
            ))}
          </div>
          <div className={styles.destination} id="novo-mentorstvo" hidden={active !== "novo-mentorstvo"}>
            <OpenMentorshipCard call={open} onOpened={() => { setJustOpened(true); retry(); }} onSignedOut={signedOut} justOpened={justOpened} />
          </div>
          <div className={styles.destination} id="zamjena" hidden={active !== "zamjena"}>
            <SubstitutionCard call={substitutions} mentorships={people} onSignedOut={signedOut} />
          </div>
          {value.works.length === 0 ? (
            <section className={step.start} aria-labelledby="mentor-first-student">
              <h2 id="mentor-first-student">{mw.empty}</h2>
              <p>{mw.emptyHint}</p>
              {value.asked.kind === "ready" && value.asked.requests.length > 0 && (
                <button type="button" className="btn" aria-controls="zahtjevi" onClick={() => {
                  setActive("zahtjevi");
                  views.current?.querySelectorAll("button")[1]?.focus();
                }}>Pregledaj zahtjeve</button>
              )}
            </section>
          ) : <MyStudents works={value.works} call={overview} base={base} fallback={<WorksList works={value.works} base={base} />} />}
          {people.length > 0 && <div className={styles.collections} data-appearance-group="mentor-collections">
            <Collection block="dates" label="Rokovi i termini">
              {people.map((m) => (
                <KeyDates key={m.mentorshipId} mentorshipId={m.mentorshipId} port={datesPort} title={keyDatesMessages.forStudent(m.name)} />
              ))}
            </Collection>
            {rounds.length > 0 && <Collection block="rounds" label="Pregled runde">
              {rounds.map((w) => (
                <RoundReview key={w.documentId} work={{ documentId: w.documentId, name: w.name, href: appHref(base, w.path) }} />
              ))}
            </Collection>}
            {started.length > 0 && <Collection block="plan" label="Etape, dogovori i poruke">
              {started.map((work) => (
                <Fragment key={work.documentId}>
                  <WorkPlan documentId={work.documentId} name={studentName(work)} title={work.title} base={base}
                    current={current} onSignedOut={signedOut} plan={plan} records={records} />
                  <ThesisPanel documentId={work.documentId} role="mentor" />
                </Fragment>
              ))}
            </Collection>}
            <Collection block="notes" label="Radne bilješke">
              {people.map((m) => (
                <MentorNotes key={m.mentorshipId} mentorshipId={m.mentorshipId} name={m.name} call={notes} onSignedOut={signedOut} />
              ))}
            </Collection>
          </div>}
        </div>
      </>
    );
  }
}
