"use client";

import { ActionRow, Button, Card, DataTable, Dialog, Notice, PageFrame, Select, SummaryList, TextArea, TextField, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useState } from "react";

import { useHost } from "../../context";
import { readAcademicYears, readAdminCourses, type InstitutionCourse, type Read } from "../reads";
import { yearLabel } from "../views";
import {
  BODY_MAX, STUDY_YEARS, TITLE_MAX, draftProblems, sendAnnouncement,
  type Audience, type Draft, type SendOutcome, type SentRow,
} from "./announcements";
import { announcementMessages as t } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";

type AudienceKind = Audience["kind"];
const KINDS: readonly AudienceKind[] = ["teachers", "students", "study_year", "course"];

export type Port = {
  send: (draft: Draft, shown?: ReadonlySet<string>) => Promise<SendOutcome>;
  years: () => Promise<Read<readonly string[]>>;
  courses: (year: string) => Promise<Read<readonly InstitutionCourse[]>>;
};
const livePort: Port = {
  send: (draft, shown) => sendAnnouncement(draft, {}, shown),
  years: () => readAcademicYears(),
  courses: (year) => readAdminCourses(year),
};

type CourseList =
  | { kind: "idle" } | { kind: "loading" } | { kind: "error" }
  | { kind: "ready"; year: string; courses: readonly InstitutionCourse[] };

/** The courses of the newest year, read only when the audience is a course. */
function useCourses(port: Port, wanted: boolean) {
  const [state, setState] = useState<CourseList>({ kind: "idle" });
  const load = useCallback(() => {
    setState({ kind: "loading" });
    void (async () => {
      const years = await port.years();
      if (years.kind !== "ok") return setState({ kind: "error" });
      const year = years.value[0];
      if (year === undefined) return setState({ kind: "ready", year: "", courses: [] });
      const courses = await port.courses(year);
      setState(courses.kind === "ok" ? { kind: "ready", year, courses: courses.value } : { kind: "error" });
    })();
  }, [port]);
  useEffect(() => { if (wanted && state.kind === "idle") load(); }, [wanted, state.kind, load]);
  return [state, load] as const;
}

function describe(audience: Audience, courses: CourseList): string {
  if (audience.kind === "study_year") return t.audienceSummary("study_year", t.studyYearOption(audience.studyYear));
  if (audience.kind === "course") {
    const course = courses.kind === "ready" ? courses.courses.find((one) => one.courseId === audience.courseId) : undefined;
    return t.audienceSummary("course", course?.name);
  }
  return t.audienceSummary(audience.kind);
}

function Compose({ port, shown, onSent, onSignedOut }: { port: Port; shown: ReadonlySet<string>; onSent: (row: SentRow) => void; onSignedOut: () => void }) {
  const [kind, setKind] = useState<AudienceKind>("students");
  const [studyYear, setStudyYear] = useState("");
  const [courseId, setCourseId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [asked, setAsked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<{ tone: "sent" | "error"; text: string } | null>(null);
  const [courses, reloadCourses] = useCourses(port, kind === "course");

  const audience: Audience =
    kind === "study_year" ? { kind, studyYear: Number(studyYear) }
    : kind === "course" ? { kind, courseId }
    : { kind };
  const draft: Draft = { audience, title, body };
  const problems = draftProblems(draft);
  const filled = studyYear !== "" || kind !== "study_year";
  const has = (problem: (typeof problems)[number]) => asked && problems.includes(problem);
  const complete = (kind !== "study_year" || filled) && title.trim() !== "" && body.trim() !== "";

  const send = async () => {
    setBusy(true);
    setAnswer(null);
    const out = await port.send(draft, shown);
    setBusy(false);
    setConfirming(false);
    if (out.kind === "sent") {
      onSent({ ...out.sent, audience, title: title.trim() });
      setAnswer({ tone: "sent", text: `${t.sentTitle}. ${t.sentCount(out.sent.recipientCount)} ${out.sent.emailCountUnknown ? t.sentEmailUnknown : t.sentEmail(out.sent.emailSentCount)}` });
      setTitle("");
      setBody("");
      setAsked(false);
    } else if (out.kind === "signedOut" && !out.unconfirmed) onSignedOut();
    // After a lost answer the form stays: the administrator must see that the notice may be out, and what it says.
    else if (out.kind === "signedOut") setAnswer({ tone: "error", text: t.signedOutAfterUnknown });
    else if (out.kind === "denied" && out.unconfirmed) setAnswer({ tone: "error", text: t.deniedAfterUnknown });
    else if (out.kind === "invalid" && out.unconfirmed) setAnswer({ tone: "error", text: t.invalidAfterUnknown });
    else setAnswer({ tone: "error", text: out.kind === "denied" ? t.deniedAnswer : out.kind === "invalid" ? t.invalid : t.unknown });
  };

  const review = () => {
    setAsked(true);
    setAnswer(null);
    if (problems.length === 0) setConfirming(true);
  };

  const course = courses.kind === "ready" ? courses.courses.find((one) => one.courseId === courseId) : undefined;
  const showPreview = problems.length === 0;

  return (
    <>
      <Card level={2} title={t.composeTitle}>
        <Select label={t.audienceLabel} value={kind} onChange={(event) => setKind(event.target.value as AudienceKind)}
          options={KINDS.map((one) => ({ value: one, label: t.audiences[one] }))} />
        {kind === "study_year" && (
          <Select label={t.studyYearLabel} value={studyYear} placeholder={t.studyYearPlaceholder} onChange={(event) => setStudyYear(event.target.value)}
            options={STUDY_YEARS.map((year) => ({ value: String(year), label: t.studyYearOption(year) }))}
            error={has("audience") ? t.problems.audience : undefined} />
        )}
        {kind === "course" && courses.kind === "error" && (
          <>
            <Notice>{t.courseError}</Notice>
            <ActionRow><Button tone="secondary" onClick={reloadCourses}>{t.courseRetry}</Button></ActionRow>
          </>
        )}
        {kind === "course" && courses.kind !== "error" && (
          <Select label={t.courseLabel} value={courseId} placeholder={t.coursePlaceholder} busy={courses.kind !== "ready"}
            onChange={(event) => setCourseId(event.target.value)}
            hint={courses.kind === "loading" || courses.kind === "idle" ? t.courseLoading : courses.courses.length === 0 ? t.courseNone : t.courseYearNote(yearLabel(courses.year))}
            options={courses.kind === "ready" ? courses.courses.map((one) => ({ value: one.courseId, label: one.name })) : []}
            error={has("audience") ? t.problems.audience : undefined} />
        )}
        <TextField label={t.titleLabel} value={title} onChange={(event) => setTitle(event.target.value)} autoComplete="off"
          hint={t.titleHint([...title].length, TITLE_MAX)}
          error={has("titleEmpty") ? t.problems.titleEmpty : has("titleLong") ? t.problems.titleLong : has("characters") ? t.problems.characters : undefined} />
        <TextArea label={t.bodyLabel} value={body} rows={8} onChange={(event) => setBody(event.target.value)}
          hint={t.bodyHint([...body].length, BODY_MAX)}
          error={has("bodyEmpty") ? t.problems.bodyEmpty : has("bodyLong") ? t.problems.bodyLong : undefined} />
        <ActionRow><Button onClick={review} disabled={busy || !complete}>{t.review}</Button></ActionRow>
        <div role="status">
          {answer?.tone === "sent" && <Notice>{answer.text}</Notice>}
        </div>
        <div role="alert">{answer?.tone === "error" && <Notice>{answer.text}</Notice>}</div>
      </Card>

      <Card level={2} title={t.previewTitle}>
        {!showPreview && <p>{t.previewEmpty}</p>}
        {showPreview && (
          <>
            <SummaryList rows={[
              { id: "to", label: t.previewTo, value: describe(audience, courses) },
              { id: "subject", label: t.previewSubject, value: title.trim() },
              { id: "text", label: t.previewText, value: body.trim() },
              { id: "count", label: t.previewCount, value: t.previewCountUnknown },
            ]} />
            {kind === "course" && course !== undefined && <p>{t.previewCourseStudents(course.students)}</p>}
          </>
        )}
      </Card>

      <Dialog open={confirming} title={t.confirmTitle} onClose={() => { if (!busy) setConfirming(false); }} dismissible={!busy}
        actions={(
          <>
            <Button tone="secondary" onClick={() => setConfirming(false)} disabled={busy}>{t.cancel}</Button>
            <Button onClick={() => void send()} disabled={busy}>{busy ? t.sending : t.confirmSend}</Button>
          </>
        )}>
        <p>{t.confirmLead}</p>
        <SummaryList rows={[
          { id: "to", label: t.previewTo, value: describe(audience, courses) },
          { id: "subject", label: t.previewSubject, value: title.trim() },
        ]} />
      </Dialog>
    </>
  );
}

function SentList({ rows }: { rows: readonly SentRow[] }) {
  const region = useRegion("hr");
  const columns: DataTableColumn<SentRow>[] = [
    { id: "at", header: t.colSentAt, rowHeader: true, cell: (row) => region.dateTime(row.createdAt) },
    { id: "audience", header: t.colAudience, cell: (row) => t.audienceSummary(row.audience.kind, row.audience.kind === "study_year" ? t.studyYearOption(row.audience.studyYear) : undefined) },
    { id: "title", header: t.colTitle, cell: (row) => row.title },
    { id: "recipients", header: t.colRecipients, numeric: true, cell: (row) => String(row.recipientCount) },
    { id: "email", header: t.colEmail, numeric: true, cell: (row) => (row.emailCountUnknown ? t.emailUnknown : String(row.emailSentCount)) },
  ];
  return (
    <Card level={2} title={t.sentListTitle}>
      <p>{t.sentListNote}</p>
      {rows.length === 0 && <p>{t.sentEmpty}</p>}
      {rows.length > 0 && <DataTable caption={t.sentTable} columns={columns} rows={rows} rowKey={(row) => row.announcementId} empty={t.sentEmpty} />}
    </Card>
  );
}

/**
 * /ustanova/obavijesti (NF-A-OBAVIJEST-WEB): the institution administrator writes a notice for teachers, students,
 * one year of study or one course, sees it as it will go, confirms, and sees what was sent in this session. Only
 * the contract's one route is used (notifications.institution-announcements.post) and it is called once per
 * confirmation; an answer that does not prove the outcome is never retried by the page.
 */
export default function AnnouncementsPage({ port = livePort }: { port?: Port }) {
  const { page, role } = useHost();
  const [sent, setSent] = useState<readonly SentRow[]>([]);
  const [signedOut, setSignedOut] = useState(false);
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={role === "admin" ? t.lead : undefined}>
        {role !== "admin" ? <Notice>{t.denied}</Notice> : signedOut ? <Notice>{t.signedOut}</Notice> : (
          <>
            <Compose port={port} shown={new Set(sent.map((row) => row.announcementId))} onSent={(row) => setSent((rows) => [row, ...rows])} onSignedOut={() => setSignedOut(true)} />
            <SentList rows={sent} />
          </>
        )}
      </PageFrame>
    </section>
  );
}
