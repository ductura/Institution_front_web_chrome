"use client";

// HOST-S5 (graditelj, 21. 11. 2026.): the student's other pages in the host:
// the access log (/student/radni-prostor/<id>/dnevnik-pristupa) and the replay (.../reprodukcija), read only through src/client.
//
// Submitted work stays bound to its receipt. Replay, the access log and text origin find a draft via
// the authenticated own-works list. Never open a document to discover its id,
// and never use an id from a query parameter for a read.
import { publishedDocumentIdOf } from "./published-document";
import { notFound, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Card, PageFrame } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { assignmentIdOf, editorWorkRead } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { withMentoredAssignments } from "../../../../../../src/components/student/mentored-assignments.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts";
import { useReplayEntry } from "../../teacher/n09/useReplayEntry";
import { ReplayOpenings } from "../access-log/ReplayOpenings";
import { EmptyReplay } from "../../teacher/n09/EmptyReplay";
import StudentReplay from "../../teacher/n09/StudentReplay";
import { pageHref, readAccessLogPage, type AccessLogCursor, type AccessLogRead } from "../access-log/read.ts";
import { AccessLogDays, AccessLogUnavailable, lastOpening } from "../access-log/AccessLogView.tsx";
import { browserTransport, createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import type { SessionMark } from "../../../../../../src/client/session-marks.ts";
import { studentHostHr as t } from "../i18n/messages.hr.ts";
import { StudentDenied } from "../read/denied";

import { readStudentHistory } from "../submission/history/contract";
import { nextPath } from "../../../bases";
import { workPagePath, workPath, type WorkDocumentPage } from "./work-pages";
import { hostText } from "../../../text";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import logStyles from "../access-log/AccessLogView.module.css";

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const UNREACHED = { ok: false, status: 0 } as const;


/** What the assignment and its work allow each page to read. */
export type WorkDocument =
  | { readonly kind: "invalid" }
  | { readonly kind: "notFound" }
  /** 403 from either read: not a read error (design alignment 27. 11. 2026., A3). */
  | { readonly kind: "denied" }
  | { readonly kind: "notStarted" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "document"; readonly assignmentId: string; readonly documentId: string; /** The title of the work, only to show it. */ readonly title: string };

/**
 * The work's document, as far as the contract gives it read-only. Signed out
 * goes to AAI@EduHr back to `page` of this work; a notice not yet acknowledged comes first.
 * A new `attempt` reads again; until it answers there is no value, as on the first read.
 */
export function useWorkDocument(raw: string, page: WorkDocumentPage, attempt = 0): WorkDocument | null {
  const { base } = useHost();
  const router = useRouter();
  const [shown, setResult] = useState<{ raw: string; page: WorkDocumentPage; attempt: number; value: WorkDocument } | null>(null);
  useEffect(() => {
    let live = true;
    const setShown = (value: WorkDocument) => setResult({ raw, page, attempt, value });
    const assignmentId = assignmentIdOf(raw);
    if (assignmentId === null) {
      setShown({ kind: "invalid" });
      return;
    }
    const here = appHref(base, workPagePath(assignmentId, page));
    void (async () => {
      const client = withMentoredAssignments(createApi());
      const [assignments, work] = await Promise.all([
        client("student.assignments.get", NONE).catch(() => UNREACHED),
        client("student.assignment-work.get", NONE).catch(() => UNREACHED),
      ]);
      if (!live) return;
      const read = editorWorkRead(assignmentId, assignments as never, work as never, { refusals: true });
      if (read.kind === "signedOut") return goToSignIn(here);
      if (read.kind === "noticeFirst") return router.replace(nextPath(base, `/student/zadatak/${assignmentId}`));
      if (read.kind !== "ready") return setShown({ kind: read.kind });
      if (read.workState === "not_started") return setShown({ kind: "notStarted" });
      if ((page === "reprodukcija" || page === "podrijetlo-teksta" || page === "dnevnik-pristupa") && read.workState === "in_progress") {
        const list = await client("student-work.works.get", NONE).catch(() => UNREACHED);
        if (!live) return;
        if (!list.ok) {
          if (list.status === 401) return goToSignIn(here);
          return setShown({ kind: list.status === 403 ? "denied" : "unavailable" });
        }
        const own = list.body.works.filter(w => w.assignmentId === assignmentId);
        const row = own.length === 1 ? own[0] : undefined;
        if (!row || row.state !== "in_progress" || row.submittedAt !== null || row.noticeChangedSinceSeen) {
          return setShown({ kind: "unavailable" });
        }
        const documentId = publishedDocumentIdOf(assignmentId, own);
        if (!documentId) return setShown({ kind: "unavailable" });
        return setShown({ kind: "document", assignmentId, documentId, title: read.title });
      }
      if (read.workState !== "submitted") return setShown({ kind: "unavailable" });
      const submission = await readSubmittedWork(assignmentId, { baseUrl: window.location.origin, fetchImpl: browserTransport })
        .catch(() => ({ kind: "nepoznato" as const }));
      if (!live) return;
      if (submission.kind === "session-expired") return goToSignIn(here);
      if (submission.kind !== "potvrdeno") return setShown({ kind: "unavailable" });
      setShown({ kind: "document", assignmentId, documentId: submission.receipt.payload.documentId, title: read.title });
    })();
    return () => {
      live = false;
    };
  }, [raw, base, page, attempt]);
  return shown?.raw === raw && shown.page === page && shown.attempt === attempt ? shown.value : null;
}

/** A3, 403: the heading and the way back to one's own space, no further text. */
function Denied({ base }: { base: string }) {
  return <div className="page"><StudentDenied base={base} /></div>;
}

/** The shared student frame: centred title, the way back above it, the content in cards. */
function Page({ title, back, children }: { title: string; back: { href: string; label: string } | null; children: ReactNode }) {
  return (
    <section className="page" data-role="student">
      <PageFrame title={title} back={back ?? undefined}>{children}</PageFrame>
    </section>
  );
}

/** S-42: who opened the student's work (PRODUCT §5 rule 17), a page at a time (`?prije=&zapis=`). */
export function AccessLogPage({ assignmentId: raw, cursor }: { assignmentId: string; cursor: AccessLogCursor | null }) {
  const { base } = useHost();
  const [attempt, setAttempt] = useState(0);
  const work = useWorkDocument(raw, "dnevnik-pristupa", attempt);
  const [log, setLog] = useState<AccessLogRead | null>(null);
  // Reads the work and then its log again. A link to this same address would read nothing: the host's
  // router is already there.
  const retry = () => { setLog(null); setAttempt((n) => n + 1); };
  const documentId = work?.kind === "document" ? work.documentId : null;
  useEffect(() => {
    if (documentId === null) return;
    let live = true;
    void readAccessLogPage(createApi(), documentId, cursor)
      .catch((): AccessLogRead => ({ kind: "unavailable" }))
      .then((result) => {
        if (live) setLog(result);
      });
    return () => {
      live = false;
    };
  }, [documentId, cursor?.beforeAt, cursor?.beforeId]);

  if (work?.kind === "notFound") notFound();
  if (work?.kind === "denied") return <Denied base={base} />;
  const id = assignmentIdOf(raw);
  const here = id === null ? "" : appHref(base, workPagePath(id, "dnevnik-pristupa"));
  if (log?.kind === "signedOut") goToSignIn(here);
  if (log?.kind === "notFound") notFound();
  const back = id === null ? null : { href: appHref(base, workPath(id)), label: t.accessLog.backToWork };

  let body: ReactNode;
  let last: string | null = null;
  if (work === null || (work.kind === "document" && (log === null || log.kind === "signedOut"))) body = <div className={look.state}><ListSkeleton label={t.accessLog.loading} /></div>;
  else if (work.kind === "invalid") body = <p role="status" className={look.state}>{t.accessLog.invalid}</p>;
  else if (work.kind === "notStarted") body = <p role="status" className={look.state}>{t.accessLog.notStarted}</p>;
  else if (work.kind !== "document" || log?.kind !== "ok") body = <div className={look.state}><AccessLogUnavailable onRetry={retry} /></div>;
  else {
    // An older page does not hold the newest opening, so it names none.
    if (cursor === null) last = lastOpening(log.days);
    body = <AccessLogDays days={log.days} olderHref={log.next === null ? null : pageHref(here, log.next)} newestHref={cursor === null ? null : here} />;
  }
  return (
    <LookPage title={t.accessLog.title} sub={t.accessLog.note} back={back ?? undefined}>
      {last !== null && <p className={`${sheet.head} ${logStyles.last}`}>{last}</p>}
      {body}
    </LookPage>
  );
}

/** The session the replay is read under: profile.me.get's tag, at this render. */
function useSessionMark(): SessionMark | null | undefined {
  const [mark, setMark] = useState<SessionMark | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const at = Date.now();
    void createApi()("profile.me.get", NONE)
      .then((me) => (me.ok ? { tag: me.body.sessionTag, at } : null))
      .catch(() => null)
      .then((value) => {
        if (live) setMark(value);
      });
    return () => {
      live = false;
    };
  }, []);
  return mark;
}

/** S-34: the student's replay of their own work, the teacher's player (PRODUCT §5 rule 5). */
export function ReplayPage({ assignmentId: raw }: { assignmentId: string }) {
  const { base } = useHost();
  const work = useWorkDocument(raw, "reprodukcija");
  const session = useSessionMark();
  const id = assignmentIdOf(raw);
  const entry = useReplayEntry(id === null ? "" : appHref(base, workPath(id)), "student");
  const readSubmissions = useCallback(async () => {
    const read = id === null ? null : await readStudentHistory(createApi(), id);
    return read?.kind === "ready" ? read.history.events : [];
  }, [id]);
  if (work?.kind === "notFound") notFound();
  if (work?.kind === "denied") return <Denied base={base} />;
  const back = id === null ? null : { href: entry.backHref, label: entry.label ?? t.replay.backToWork };

  let body: ReactNode;
  if (work === null || (work.kind === "document" && session === undefined)) {
    body = <Card level={2} title={t.replay.cardTitle}><p role="status">{hostText.loading}</p></Card>;
  } else if (work.kind === "invalid") {
    body = <Card level={2} title={t.replay.cardTitle}><p role="status">{t.replay.invalid}</p></Card>;
  } else if (work.kind === "notStarted") {
    body = entry.submittedRevision === undefined
      ? <EmptyReplay beforeStart={t.replay.notStarted} />
      : <Card level={2} title={t.replay.cardTitle}><p role="alert">{t.replay.unavailable}</p></Card>;
  } else if (work.kind !== "document") {
    body = <Card level={2} title={t.replay.cardTitle}><p role="alert">{t.replay.unavailable}</p><p>{t.replay.unavailableStudent}</p></Card>;
  } else {
    body = <>
      <StudentReplay Openings={ReplayOpenings} assignmentId={work.assignmentId} documentId={work.documentId} title={work.title} session={session ?? null} target={entry.target} readSubmissions={readSubmissions} {...(back === null ? {} : { exit: back })}
        submitted={entry.submittedRevision === undefined ? undefined : { assignmentId: id ?? "", revision: entry.submittedRevision }} />
      <p className="meta"><a href={appHref(base, workPagePath(work.assignmentId, "dnevnik-pristupa"))}>{t.accessLog.title}</a></p>
    </>;
  }
  return <Page title={t.replay.titleStudent} back={back}>{body}</Page>;
}
