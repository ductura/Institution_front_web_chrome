"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PageState, searchMatcher } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { browserTransport, signInHref } from "../../../../../../src/client/api.ts";
import { readArchive, requestOwnExport, type ArchiveOutcome, type ArchiveWork, type OwnExportOutcome } from "../../../../../../src/client/student-archive.ts";
import { listStudentDataExports, type ListOutcome } from "../../../../../../src/client/student-data-export.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read";

import { useHost } from "../../context";
import { SignOutDialogButton } from "../../SignOut";
import { useRegion } from "../../settings/region/use-region";
import PdfExport from "../../editor/export/PdfExport";
import { yearLabel } from "../courses/model";
import { courseSlots } from "../home/desk";
import { Find, LookPage } from "../look/Look";
import { StudentDenied } from "../read/denied";
import { SubmissionRule } from "../submission/submit/SubmissionRule";
import SubmissionPackage from "../submission-package/SubmissionPackage";
import look from "../look/look.module.css";
import styles from "./ArchivePage.module.css";
import { archiveText as t } from "./archive-messages.hr";
import { canRequest, dayText, exportViewOf, groupArchive, keptSubmission, type HeldToken } from "./archive-model";
import { entryOf, type PortfolioOne } from "./port";

export const ARCHIVE_PATH = "/student/moji-zadaci/arhiva";

/** The reads and the request the page makes; tests hand in their own. */
export type ArchiveDeps = {
  readonly archive: () => Promise<ArchiveOutcome>;
  readonly exports: () => Promise<ListOutcome>;
  readonly request: () => Promise<OwnExportOutcome>;
  /** The portfolio entry of one work, read when the student opens its export. */
  readonly entry: (assignmentId: string, title: string) => Promise<PortfolioOne>;
};

export const browserArchiveDeps = (): ArchiveDeps => ({
  archive: () => readArchive(),
  exports: () => listStudentDataExports(),
  request: () => requestOwnExport(),
  entry: (assignmentId, title) => entryOf({
    submission: (id) => readSubmittedWork(id, { baseUrl: window.location.origin, fetchImpl: browserTransport }),
  }, assignmentId, title),
});

/**
 * "Moja arhiva" (NF-S-ARHIVA-WEB): the student's own works by academic year and course, also of a closed course,
 * with the day the retention period deletes each; per work the existing portfolio export, and "Izvezi sve" with the
 * state of the package. Search changes only the list, never the scope of the export.
 */
export default function ArchivePage({ deps = browserArchiveDeps() }: { deps?: ArchiveDeps }) {
  const { base } = useHost();
  const [read, setRead] = useState<ArchiveOutcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void deps.archive().then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [attempt]); // deps is fixed for the page's life; a new attempt reads again.

  const [query, setQuery] = useState("");
  const page = (body: ReactNode, actions?: ReactNode) => (
    <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, "/student/moji-radovi"), label: t.back }} actions={actions}>{body}</LookPage>
  );
  if (read === null) return page(<div className={look.state}><PageState kind="loading" label={t.loading} /></div>);
  if (read.kind === "signedOut") {
    return page(<div className={look.state}><p role="status">{t.signedOut}</p><div className={styles.gap}><a className={look.btn} href={signInHref(appHref(base, ARCHIVE_PATH))}>{t.signIn}</a></div></div>);
  }
  if (read.kind === "denied") return page(<div className={look.state}><StudentDenied base={base} /></div>);
  if (read.kind === "unavailable") {
    return page(<div className={look.state}><p role="alert">{t.unavailable}</p><div className={styles.gap}><button type="button" className={look.btn} onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></div></div>);
  }
  return page(
    <div className={styles.archive}>
      {read.works.length === 0 ? <p className={look.quiet}>{t.empty}</p> : <Years works={read.works} deps={deps} query={query} />}
      <ExportAll deps={deps} />
      <MoveFaculty />
    </div>,
    read.works.length === 0 ? null : <Find label={t.search} value={query} onChange={setQuery} />,
  );
}

/** FAK-18: leaving for another faculty. The other account is reached by signing out: AAI@EduHr asks again. */
function MoveFaculty() {
  const { institution } = useHost();
  return (
    <section className={styles.move} aria-labelledby="archive-move-title" data-archive-move="">
      <h2 id="archive-move-title">{t.move.title}</h2>
      <p>{t.move.lead(institution)}</p>
      <p>{t.move.draft}</p>
      <SignOutDialogButton className={look.btn} label={t.move.signIn} />
    </section>
  );
}

const deletion = (work: ArchiveWork) => {
  if (work.deletesOn === null) return t.undecided;
  const day = dayText(work.deletesOn);
  return day === null ? t.dateUnavailable : t.deletesOn(day);
};

function Years({ works, deps, query }: { works: readonly ArchiveWork[]; deps: ArchiveDeps; query: string }) {
  const match = searchMatcher(query);
  const hits = new Set(works.filter(w => match(`${w.assignmentTitle} ${w.courseName} ${w.academicYear}`)));
  const slots = useMemo(() => courseSlots(works.map((w) => w.courseName)), [works]);
  // Hiding instead of unmounting keeps an opened PDF or package in place when the query is cleared.
  return (
    <div>
      <p role="status" className={hits.size === 0 ? look.none : look.sr}>{hits.size === 0 ? t.noMatches : t.found(hits.size)}</p>
      {groupArchive(works).map(y => {
        const all = y.courses.flatMap((c) => c.works);
        // The day of deletion is said once: beside the year or under the course when all its works share it.
        const shared = all.every((w) => deletion(w) === deletion(all[0]!)) ? deletion(all[0]!) : null;
        return (
          <section key={y.year} className={styles.year} aria-label={t.year(yearLabel(y.year))} data-archive-year={y.year} hidden={!all.some(w => hits.has(w))}>
            <div className={styles.head}>
              <h2>{t.year(yearLabel(y.year))}</h2>
              {shared === null ? null : <p className={look.quiet} data-archive-deletes="">{shared}</p>}
            </div>
            <div className={styles.shelf}>
              {y.courses.map(c => {
                const same = shared === null && c.works.every((w) => deletion(w) === deletion(c.works[0]!));
                return <section key={c.courseId} aria-label={c.courseName} data-archive-course={c.courseId} data-slot={slots.get(c.courseName)} hidden={!c.works.some(w => hits.has(w))}>
                  <h3 className={look.course}>{c.courseName}</h3>
                  <ul>{c.works.map(w => <li key={w.workId} hidden={!hits.has(w)}><ArchiveEntry work={w} deps={deps} deletes={shared === null && !same ? deletion(w) : null} /></li>)}</ul>
                  {same ? <p className={look.quiet} data-archive-deletes="">{deletion(c.works[0]!)}</p> : null}
                </section>;
              })}
            </div>
          </section>
        );
      })}
      {hits.size > 0 && <p className={`${styles.gap} ${look.quiet}`}>{t.retentionScope}</p>}
    </div>
  );
}

/** One work as its cover, with its submission stamped on it. */
function ArchiveEntry({ work, deps, deletes }: { work: ArchiveWork; deps: ArchiveDeps; deletes: string | null }) {
  const region = useRegion("hr");
  const last = work.submissions.at(-1);
  const [showRule, setShowRule] = useState(false);
  return (
    <>
      <div className={styles.cover}>
        <h4>{work.assignmentTitle}</h4>
        {last === undefined || last.withdrawn ? null : <span className={styles.seal} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg></span>}
      </div>
      <div className={styles.about}>
        <p>{last === undefined ? t.notSubmitted : t.submitted(region.date(last.submittedAt))}</p>
        {last?.afterDeadline ? <p>{t.afterDeadline}</p> : null}
        {last?.withdrawn ? <p>{t.withdrawn}</p> : null}
        {deletes === null ? null : <p className={look.quiet} data-archive-deletes="">{deletes}</p>}
        <details className={styles.rule} onToggle={event => setShowRule(event.currentTarget.open)}>
          <summary className={look.link}>{t.rule}<span className={look.sr}> — {work.assignmentTitle}</span></summary>
          {showRule && <SubmissionRule documentId={work.workId} view="archive" />}
        </details>
        {keptSubmission(work) !== null ? <WorkExport work={work} deps={deps} /> : null}
      </div>
    </>
  );
}

/** The existing portfolio export of one work (PDF and package), read only when the student asks for it. */
function WorkExport({ work, deps }: { work: ArchiveWork; deps: ArchiveDeps }) {
  const { base } = useHost();
  const [one, setOne] = useState<PortfolioOne | "open" | null>(null);
  const open = () => {
    setOne("open");
    void deps.entry(work.assignmentId, work.assignmentTitle).then(setOne);
  };
  if (one === null) return <button type="button" className={look.link} onClick={open}>{t.portfolio}</button>;
  if (one === "open") return <p role="status">{t.portfolioLoading}</p>;
  if (one.kind === "signedOut") return (
    <p role="alert">{t.signedOut} <a className={look.link} href={signInHref(appHref(base, ARCHIVE_PATH))}>{t.signIn}</a></p>
  );
  if (one.kind === "unavailable") return (
    <><p role="alert">{t.portfolioNone}</p><button type="button" className={look.link} onClick={open}>{t.retry}</button></>
  );
  if (one.kind !== "entry" || one.raw.status !== "submitted") return <p>{t.portfolioNone}</p>;
  const e = one.raw;
  return (
    <div className={styles.export} data-archive-export="">
      <PdfExport assignmentId={e.assignmentId} version={{ documentId: e.documentId, versionId: e.versionId, title: e.title }} here={ARCHIVE_PATH} />
      <SubmissionPackage assignmentId={e.assignmentId} submissionId={e.submissionId} kind="package" />
    </div>
  );
}

type Notice = "open" | "limit" | "unavailable" | null;

/** "Izvezi sve": the newest export of the student and its state; the one-time link only on the page that asked. */
function ExportAll({ deps }: { deps: ArchiveDeps }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const [list, setList] = useState<ListOutcome | null>(null);
  const [held, setHeld] = useState<HeldToken | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void deps.exports().then((r) => { if (live) setList(r); });
    return () => { live = false; };
  }, [attempt]);

  const request = async () => {
    setBusy(true);
    setNotice(null);
    const out = await deps.request();
    setList(null);
    setBusy(false);
    if (out.kind === "ok") setHeld({ exportId: out.exportId, token: out.token });
    else setNotice(out.kind === "open" || out.kind === "limit" ? out.kind : "unavailable");
    setAttempt((n) => n + 1);
  };

  const view = list?.kind === "ok" ? exportViewOf(list.exports, held) : null;
  return (
    <section className={styles.all} aria-labelledby="archive-all-title" data-archive-all={view?.kind ?? "unknown"}>
      <h2 id="archive-all-title">{t.all.title}</h2>
      <p className={look.quiet}>{t.all.lead}</p>
      {list === null ? <p role="status">{t.loading}</p> : null}
      {list !== null && list.kind !== "ok" ? <p role="alert">{t.all.unavailable}</p> : null}
      {view?.kind === "preparing" ? <p role="status">{t.all.preparing}</p> : null}
      {view?.kind === "ready" ? (
        <>
          <p role="status">{view.expiresAt === null ? t.all.ready : t.all.readyUntil(region.dateTime(view.expiresAt))}</p>
          {view.token !== null
            ? <p className={styles.go}><a className={`${look.btn} ${look.main} ${styles.go}`} href={appHref(base, `/izvoz-podataka/${encodeURIComponent(view.token)}`)}>{t.all.download}</a></p>
            : <p>{t.all.noToken}</p>}
        </>
      ) : null}
      {view?.kind === "downloaded" ? <p>{t.all.downloaded}</p> : null}
      {view?.kind === "expired" ? <p>{t.all.expired}</p> : null}
      {notice !== null ? <p role="alert">{notice === "unavailable" ? t.all.unavailable : t.all[notice]}</p> : null}
      {view !== null && canRequest(view) ? <button type="button" className={`${look.btn} ${look.main} ${styles.go}`} onClick={() => { void request(); }} disabled={busy}>{busy ? t.all.busy : t.all.request}</button> : null}
      {list !== null && (view === null || !canRequest(view)) ? <button type="button" className={look.link} onClick={() => { setNotice(null); setList(null); setAttempt((n) => n + 1); }}>{t.all.refresh}</button> : null}
    </section>
  );
}
