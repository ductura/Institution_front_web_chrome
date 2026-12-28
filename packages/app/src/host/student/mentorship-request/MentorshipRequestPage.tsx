"use client";

import { Consultations } from "../overview/Consultations";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button, Select } from "@ductura/ui";

import { createApi, goToSignIn, type Input } from "../../../../../../src/client/api";
import {
  canWithdraw, nameText, studentMentorshipCall, WORK_TYPES, type CandidatesRead, type MentorshipRead, type MentorshipWorkType, type StudentMentorshipCall,
} from "../../../../../../src/client/mentorship";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useRegion } from "../../settings/region/use-region";
import { useHost } from "../../context";
import { hostText } from "../../../text";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import KeyDates from "../../teacher/key-dates/KeyDates";
import { keyDatesPort, type KeyDatesCall } from "../../teacher/key-dates/contract";
import { keyDatesMessages } from "../../teacher/key-dates/messages.hr";
import { StudentSubstitutes } from "../../teacher/mentorships/StudentSubstitutes";
import type { SubstitutionCall } from "../../teacher/mentorships/substitution";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import styles from "./Request.module.css";
import { mentorshipRequestText as t, refreshRequests } from "./messages.hr";
import { readOpened, withoutApproved, type OpenedCall, type OpenedMentorship, type OpenedRead } from "./opened";
import { approvedOf, canRetarget, readMentorCandidates, readMyMentorshipRequests, sendRequest, statusText, withdrawRequest, type Followup, type Note } from "./model";

/** The student's transport: the contract routes of mentorship.* through createApi. */
const defaultCall = () => studentMentorshipCall();
/** MK-13: the same timeline the mentor sees (mentorship.key-dates.get), for each approved mentorship. */
const keyDatesCall = () => createApi();
/** F4-MEN-R01: notifications.mentorship-opened.list.get, the mentorships a teacher opened for the student. */
const openedCall = () => createApi();
/** NF-A-MENTOR-ZAMJENA-WEB: mentorship.substitutions.get, who substitutes the mentor. */
const substitutionsCall = (): SubstitutionCall => {
  const call = createApi();
  return (id, input) => call(id, input as Input<typeof id>);
};

/**
 * Student: "Zahtjev za mentorstvo" (WEB-1404). The form sends a request, the list
 * shows each as "Čeka odluku", "Odobreno" or "Odbijeno" (never the reason, P-6),
 * and a pending one can be withdrawn. A note follows only the server's answer (B-6).
 * WEB-NF6-ETAPE (MK-7): "Moje mentorstvo" names the mentor of each approved request; a declined one says
 * its reason is not available yet (2148; not in the contract) and can go to another teacher.
 * F4-MEN-R01 (odluka 4): "Moje mentorstvo" also lists each mentorship a teacher opened for the student
 * (notifications.mentorship-opened), read on its own; its failure says so and never hides the requests.
 * `call` is for tests; the page uses the client.
 */
export default function MentorshipRequestPage({ call = defaultCall, keyDates = keyDatesCall, openedBy = openedCall, substitutions = substitutionsCall }:
  { call?: () => StudentMentorshipCall; keyDates?: () => KeyDatesCall; openedBy?: () => OpenedCall; substitutions?: () => SubstitutionCall }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const shownDate = (iso: string): string => region.date(iso) || iso;
  const datesPort = useMemo(() => keyDatesPort(keyDates), [keyDates]);
  const here = appHref(base, "/student/zahtjev-za-mentorstvo");
  const [read, setRead] = useState<MentorshipRead | null>(null);
  const [opened, setOpened] = useState<OpenedRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [candidates, setCandidates] = useState<CandidatesRead | null>(null);
  const [teacherId, setTeacherId] = useState("");
  const [workType, setWorkType] = useState<MentorshipWorkType>("bachelor_thesis");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [verify, setVerify] = useState(false);
  const canChoose = candidates?.kind === "ready" && candidates.candidates.length > 0;
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let live = true;
    void readMyMentorshipRequests(call()).then((result) => {
      if (!live) return;
      if (result.kind === "session-expired") goToSignIn(here);
      setRead(result);
      if (result.kind === "ready") setVerify(false);
    });
    void readOpened(openedBy()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setOpened(result);
    });
    void readMentorCandidates(call()).then((result) => {
      if (!live) return;
      if (result.kind === "session-expired") goToSignIn(here);
      setCandidates(result);
      // A teacher who dropped off the list can no longer be chosen.
      if (result.kind === "ready") setTeacherId((id) => (result.candidates.some((c) => c.teacherId === id) ? id : ""));
    });
    return () => { live = false; };
    // `call` and `here` are stable per mount; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  function retryRead() {
    setNote(null);
    setRead(null);
    setCandidates(null);
    setAttempt((n) => n + 1);
  }

  const finish = useCallback((followup: Followup | null) => {
    setBusy(null);
    if (followup === null) { goToSignIn(here); return; }
    setNote(followup.note);
    setVerify(followup.verify === true);
    if (followup.refresh) { setRead(null); setAttempt((n) => n + 1); }
  }, [here]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy !== null || verify || !canChoose || read === null) return;
    setNote(null);
    if (teacherId === "") { setNote({ tone: "alert", text: t.fieldTeacherRequired }); return; }
    setBusy("send");
    const followup = await sendRequest(call(), { workType, teacherId });
    finish(followup);
  }

  async function withdraw(requestId: string) {
    if (busy !== null || verify) return;
    setNote(null);
    setBusy(requestId);
    finish(await withdrawRequest(call(), requestId));
  }

  function retarget(type: MentorshipWorkType) {
    setWorkType(type);
    setTeacherId("");
    setNote({ tone: "status", text: t.retargetNote });
    const select = formRef.current?.querySelector("select");
    select?.focus();
    select?.scrollIntoView?.({ block: "center" });
  }

  let list;
  let approved: ReturnType<typeof approvedOf> | null = null;
  if (read === null || read.kind === "session-expired") list = <ListSkeleton label={hostText.loading} />;
  else if (read.kind === "nepoznato") list = <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => { if (busy === null) retryRead(); } }} />;
  else {
    approved = approvedOf(read.requests);
    list = read.requests.length === 0 ? <p className={look.quiet}>{t.empty}</p> : (
      <ul className={sheet.rows}>
        {read.requests.map((request) => (
          <li key={request.requestId} className={styles.request} data-testid="mentorship-request">
            <div>
              <h3>{t.workTypes[request.workType]}</h3>
              <p className={styles.meta} id={`mentor-${request.requestId}`}>
                <span>{t.teacherLabel.replace("{name}", nameText(request.teacherName) ?? t.teacherUnnamed)}</span>
                <time dateTime={request.requestedAt}>{t.sentOn.replace("{date}", shownDate(request.requestedAt))}</time>
                {request.endedAt !== null && (
                  <time dateTime={request.endedAt}>
                    {(request.state === "withdrawn" ? t.withdrawnOn : t.decidedOn).replace("{date}", shownDate(request.endedAt))}
                  </time>
                )}
              </p>
              {canRetarget(request) && <p className={sheet.fine}>{t.declinedReason}</p>}
            </div>
            <span className={styles.state} data-state={request.state}>{statusText(request)}</span>
            {canRetarget(request) && (
              <button type="button" className={look.btn} disabled={busy !== null || verify || !canChoose}
                aria-describedby={`mentor-${request.requestId}`} aria-label={`${t.retarget}: ${t.workTypes[request.workType]}`}
                onClick={() => retarget(request.workType)}>{t.retarget}</button>
            )}
            {canWithdraw(request) && (
              <Button size="small" tone="ghost" busy={busy === request.requestId} disabled={verify || (busy !== null && busy !== request.requestId)}
                aria-describedby={`mentor-${request.requestId}`} aria-label={`${t.withdraw}: ${t.workTypes[request.workType]}`}
                onClick={() => void withdraw(request.requestId)}>
                {busy === request.requestId ? t.withdrawing : t.withdraw}
              </Button>
            )}
          </li>
        ))}
      </ul>
    );
  }

  // F4-MEN-R01: the mentorships a teacher opened stand first; one that is also an approved request shows once.
  const openedList: OpenedMentorship[] = opened?.kind === "ready"
    ? withoutApproved(opened.opened, (approved ?? []).flatMap((r) => (r.mentorshipId === null ? [] : [r.mentorshipId]))) : [];
  const shown = openedList.length + (approved?.length ?? 0);
  const dates = (id: string | null, name: Parameters<typeof nameText>[0]) => id === null ? null
    : <KeyDates mentorshipId={id} port={datesPort} title={keyDatesMessages.forMentor(nameText(name) ?? t.teacherUnnamed)} named />;
  const mine = approved === null && opened?.kind !== "ready" && opened?.kind !== "unavailable" ? null : (
    <section>
      <h2 className={sheet.head}>{t.mine.title}</h2>
      {opened?.kind === "unavailable" && <p role="alert" className={sheet.error}>{t.mine.openedUnavailable}</p>}
      {shown === 0 && approved !== null && opened?.kind === "ready" && <p className={look.quiet}>{t.mine.empty}</p>}
      {shown > 0 && (
        <>
          <ul className={styles.mentors}>
            {openedList.map((o) => (
              <li key={o.id} className={styles.mine}>
                <div data-testid="my-mentorship">
                  <h3>{t.mine.mentor.replace("{type}", t.workTypes[o.workType]).replace("{name}", nameText(o.mentorName) ?? t.teacherUnnamed)}
                    {o.readAt === null && <>{" "}<small>{t.mine.openedNew}</small></>}</h3>
                  <p className={styles.meta}>
                    <span>{t.mine.openedOn.replace("{date}", shownDate(o.createdAt))}</span>
                    {o.topic !== null && <span>{t.mine.openedTopic.replace("{topic}", o.topic)}</span>}
                  </p>
                </div>
                {dates(o.mentorshipId, o.mentorName)}
              </li>
            ))}
            {(approved ?? []).map((request) => (
              <li key={request.requestId} className={styles.mine}>
                <div data-testid="my-mentorship">
                  <h3>{t.mine.mentor.replace("{type}", t.workTypes[request.workType]).replace("{name}", nameText(request.teacherName) ?? t.teacherUnnamed)}</h3>
                  <p className={styles.meta}><span>{t.mine.openedOn.replace("{date}", shownDate(request.endedAt ?? request.requestedAt))}</span></p>
                </div>
                {dates(request.mentorshipId, request.teacherName)}
              </li>
            ))}
          </ul>
          <Consultations base={base}/>
          <p className={`${sheet.wrap} ${look.quiet}`}>{t.mine.start} <a className={look.btn} href={appHref(base, "/student/moji-zadaci")}>{t.mine.toTasks}{ICONS.arrow}</a>
            <a className={look.btn} href={appHref(base, "/student/moji-radovi")}>Radovi i konzultacije{ICONS.arrow}</a>
            <a className={look.btn} href={appHref(base, "/student/moji-zahtjevi")}>Moji zahtjevi{ICONS.arrow}</a>
          </p>
        </>
      )}
    </section>
  );

  return (
    <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, "/student/moji-zadaci"), label: t.back }}>
      <div className={styles.desk}>
        <div className={styles.lists}>
          {note !== null && (note.tone === "alert" ? <p role="alert" className={sheet.error}>{note.text}</p> : <p role="status">{note.text}</p>)}
          {verify && read?.kind === "ready" && <p><button type="button" className={look.btn} onClick={retryRead}>{refreshRequests}</button></p>}
          {shown > 0 && mine}
          <section>
            <h2 className={sheet.head}>{t.listTitle}</h2>
            {list}
          </section>
          {shown === 0 && mine}
          {/* NF-A-MENTOR-ZAMJENA-WEB: who substitutes the mentor, and when. */}
          <StudentSubstitutes call={substitutions} onSignedOut={() => goToSignIn(here)} />
        </div>
        <section className={styles.form} aria-labelledby="novi-zahtjev">
          <h2 id="novi-zahtjev" className={sheet.head}>{t.formTitle}</h2>
          <form ref={formRef} onSubmit={(event) => void send(event)}>
            {candidates !== null && candidates.kind === "nepoznato" && <>
              <p role="alert" className={sheet.error}>{t.candidatesUnavailable}</p>
              {read?.kind === "ready" && !verify && <button type="button" className={look.btn} disabled={busy !== null} onClick={retryRead}>{t.retry}</button>}
            </>}
            {candidates !== null && candidates.kind === "ready" && candidates.candidates.length === 0 && <p>{t.noCandidates}</p>}
            <Select label={t.fieldTeacher} value={teacherId} disabled={!canChoose}
              options={[{ value: "", label: t.fieldTeacherPlaceholder }, ...(candidates?.kind === "ready" ? candidates.candidates.map((c) => ({ value: c.teacherId, label: [nameText(c.name) ?? t.teacherUnnamed, c.department].filter((x) => x !== null).join(", ") })) : [])]}
              onChange={(event) => setTeacherId(event.target.value)} />
            <Select label={t.fieldType} value={workType} options={WORK_TYPES.map((value) => ({ value, label: t.workTypes[value] }))}
              onChange={(event) => setWorkType(event.target.value as MentorshipWorkType)} />
            <button type="submit" className={`${look.btn} ${look.main}`} aria-busy={busy === "send" || undefined} aria-disabled={busy === "send" || undefined}
              disabled={(busy !== null && busy !== "send") || !canChoose || verify || read === null}>
              {busy === "send" ? t.sending : t.send}
            </button>
          </form>
        </section>
      </div>
    </LookPage>
  );
}
