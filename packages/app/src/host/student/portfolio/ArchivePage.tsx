"use client";

import { useEffect, useState } from "react";
import { Button, Card, PageFrame, PageState, SearchField, searchMatcher } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { browserTransport, signInHref } from "../../../../../../src/client/api.ts";
import { readArchive, requestOwnExport, type ArchiveOutcome, type ArchiveWork, type OwnExportOutcome } from "../../../../../../src/client/student-archive.ts";
import { listStudentDataExports, type ListOutcome } from "../../../../../../src/client/student-data-export.ts";
import { readSubmittedWork } from "../../../../../../src/components/editor/mentor/work-state/submitted-work-read";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import PdfExport from "../../editor/export/PdfExport";
import { StudentDenied } from "../read/denied";
import SubmissionPackage from "../submission-package/SubmissionPackage";
import styles from "./Archive.module.css";
import { archiveText as t } from "./archive-messages.hr";
import { canRequest, dayText, exportViewOf, groupArchive, keptSubmission, type HeldToken } from "./archive-model";
import { submittedDate } from "./model";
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

  let body;
  if (read === null) body = <PageState kind="loading" label={t.loading} />;
  else if (read.kind === "signedOut") {
    body = <p role="status">{t.signedOut} <a className="btn" href={signInHref(appHref(base, ARCHIVE_PATH))}>{t.signIn}</a></p>;
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind === "unavailable") body = <><p role="alert">{t.unavailable}</p><Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></>;
  else body = (
    <>
      <ExportAll deps={deps} />
      {read.works.length === 0 ? <p>{t.empty}</p> : <ArchiveList works={read.works} deps={deps} />}
    </>
  );

  return (
    <PageFrame title={t.title} lede={t.lead} back={{ href: appHref(base, "/student/moji-zadaci"), label: t.back }}>
      {body}
    </PageFrame>
  );
}

function ArchiveList({ works, deps }: { works: readonly ArchiveWork[]; deps: ArchiveDeps }) {
  const [query, setQuery] = useState("");
  const match = searchMatcher(query);
  const hits = new Set(works.filter(w => match(`${w.assignmentTitle} ${w.courseName} ${w.academicYear}`)));
  // Hiding instead of unmounting keeps an opened PDF or package in place when the query is cleared.
  return (
    <div className={styles.archive}>
      <SearchField fill label={t.search} value={query} onChange={setQuery} resultCount={hits.size} />
      {hits.size === 0 && <p role="status">{t.noMatches}</p>}
      {groupArchive(works).map(y => (
        <section key={y.year} aria-label={t.year(y.year)} data-archive-year={y.year}
          hidden={!y.courses.some(c => c.works.some(w => hits.has(w)))}>
          <h2>{t.year(y.year)}</h2>
          {y.courses.map(c => (
            <section key={c.courseId} aria-label={c.courseName} data-archive-course={c.courseId} hidden={!c.works.some(w => hits.has(w))}>
              <h3>{c.courseName}</h3>
              <ul className={styles.works}>{c.works.map(w => (
                <li key={w.workId} hidden={!hits.has(w)}><ArchiveEntry work={w} deps={deps} /></li>
              ))}</ul>
            </section>
          ))}
        </section>
      ))}
    </div>
  );
}

function ArchiveEntry({ work, deps }: { work: ArchiveWork; deps: ArchiveDeps }) {
  const kept = keptSubmission(work);
  const last = work.submissions.at(-1);
  const deletes = work.deletesOn === null ? null : dayText(work.deletesOn);
  return (
    <Card title={work.assignmentTitle}>
      <p data-archive-deletes="">{deletes === null ? t.noDeletion : t.deletesOn(deletes)}</p>
      {last === undefined ? <p>{t.notSubmitted}</p> : (
        <p>{t.submitted(submittedDate(last.submittedAt))}{last.afterDeadline ? `, ${t.afterDeadline}` : ""}</p>
      )}
      {last?.withdrawn ? <p>{t.withdrawn}</p> : null}
      {kept !== null ? <WorkExport work={work} deps={deps} /> : null}
    </Card>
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
  if (one === null) return <Button tone="quiet" onClick={open}>{t.portfolio}</Button>;
  if (one === "open") return <p role="status">{t.portfolioLoading}</p>;
  if (one.kind === "signedOut") return (
    <p role="alert">{t.signedOut} <a className="btn" href={signInHref(appHref(base, ARCHIVE_PATH))}>{t.signIn}</a></p>
  );
  if (one.kind === "unavailable") return (
    <><p role="alert">{t.portfolioNone}</p><Button tone="quiet" onClick={open}>{t.retry}</Button></>
  );
  if (one.kind !== "entry" || one.raw.status !== "submitted") return <p>{t.portfolioNone}</p>;
  const e = one.raw;
  return (
    <div data-archive-export="">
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
    <section className={styles.actions} aria-labelledby="archive-all-title" data-archive-all={view?.kind ?? "unknown"}>
      <h2 id="archive-all-title">{t.all.title}</h2>
      <p>{t.all.lead}</p>
      {list === null ? <p role="status">{t.loading}</p> : null}
      {list !== null && list.kind !== "ok" ? <p role="alert">{t.all.unavailable}</p> : null}
      {view?.kind === "preparing" ? <p role="status">{t.all.preparing}</p> : null}
      {view?.kind === "ready" ? (
        <>
          <p role="status">{view.expiresAt === null ? t.all.ready : t.all.readyUntil(region.dateTime(view.expiresAt))}</p>
          {view.token !== null
            ? <p><a className="btn" href={appHref(base, `/izvoz-podataka/${encodeURIComponent(view.token)}`)}>{t.all.download}</a></p>
            : <p>{t.all.noToken}</p>}
        </>
      ) : null}
      {view?.kind === "downloaded" ? <p>{t.all.downloaded}</p> : null}
      {view?.kind === "expired" ? <p>{t.all.expired}</p> : null}
      {notice !== null ? <p role="alert">{notice === "unavailable" ? t.all.unavailable : t.all[notice]}</p> : null}
      {view !== null && canRequest(view) ? <Button onClick={() => { void request(); }} disabled={busy}>{busy ? t.all.busy : t.all.request}</Button> : null}
      {list !== null && (view === null || !canRequest(view)) ? <Button tone="quiet" onClick={() => { setNotice(null); setList(null); setAttempt((n) => n + 1); }}>{t.all.refresh}</Button> : null}
    </section>
  );
}
