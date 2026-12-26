"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { goToSignIn } from "@/client/api";
import { readStudentNotice, type StudentNoticeRead } from "@/client/student-notice";
import { appHref } from "@/components/shell/nav";
import sheet from "../sheet/sheet.module.css";
import styles from "./Notice.module.css";
import { noticeWindow } from "./window";
import { studentHostHr as t } from "../i18n/messages.hr";
import { nextPath } from "../../../bases";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import HostNotice from "../enrol/HostNotice";
import { editorPath } from "../enrol/model";
import NoticeSummary from "./NoticeSummary";
import { workTeamText } from "../work-team/messages.hr";
import { peerReviewText } from "../peer-review/messages.hr";
import { addinWordText } from "../addin-word/messages.hr";
import { addinWordPath } from "../addin-word/model";

export default function NoticePage({ assignmentId }: { assignmentId: string }) {
  // Navigation can reuse the page. Unmount both the read and its confirmation before showing another assignment.
  return <AssignmentNotice key={assignmentId} assignmentId={assignmentId} />;
}

function AssignmentNotice({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}`);
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  const [notice, setNotice] = useState<StudentNoticeRead | null>(null);

  useEffect(() => {
    let active = true;
    void readStudentNotice(assignmentId).then((loaded) => {
      // P-9 (a): opening the notice sends nothing; only the acknowledgment is written.
      if (!active) return;
      setNotice(loaded);
      if (loaded.kind === "signedOut") goToSignIn(here);
    });
    return () => { active = false; };
  }, [assignmentId, attempt, here]);

  const retry = () => {
    setNotice(null);
    setAttempt((previous) => previous + 1);
  };

  const view = notice?.kind === "available" ? notice.view : null;
  const timing = view ? noticeWindow(view.opensAt, view.dueAt, Date.now()) : null;
  const viewId = view?.assignmentId;
  // R-19: a fresh confirmation goes straight to the work (E-7).
  const openWork = useCallback(() => {
    if (viewId) router.push(nextPath(base, editorPath(viewId)));
  }, [router, base, viewId]);

  const backLink = { href: appHref(base, "/student/moji-kolegiji"), label: t.student.backToAssignments, inBar: true } as const;
  // G4: a 401 goes straight to AAI@EduHr and back (returnTo), as on /rad; until then it shows loading, no sign-in card.
  if (notice === null || notice.kind !== "available") {
    return (
      <LookPage title={t.student.title} back={backLink}>
        <div className={`${look.state} ${sheet.full}`}>
          {notice === null || notice.kind === "signedOut" ? <ListSkeleton label={t.student.loading} />
            : notice.kind === "unavailable" ? <LoadAlert body={t.student.unavailable} retry={{ label: t.auth.retry, onRetry: retry }} />
            : <p role="status">{t.student[notice.kind]}</p>}
          {notice?.kind === "notFound" ? <p className={look.act}><a className={look.btn} href={appHref(base, "/student/upis-u-kolegij")}>{t.student.enroll.title}{ICONS.arrow}</a></p> : null}
        </div>
      </LookPage>
    );
  }
  // E-6 `nijeotvoren`: only the assignment, no summary and no ways into the work.
  const open = timing !== "notOpen";
  return (
    <HostNotice
      view={notice.view}
      timing={timing ?? "open"}
      editorHref={appHref(base, editorPath(notice.view.assignmentId))}
      backHref={appHref(base, "/student/moji-kolegiji")}
      onReload={retry}
      onOpenWork={openWork}
      // E-6 BACK: "Moji kolegiji i zadaci" leads to E-3 (R-22).
      back={backLink}
      summary={open ? <NoticeSummary view={notice.view} /> : null}
      ways={open ? (
        <ul className={styles.ways}>
          {/* WEB-V19-GRUPA: the way into the student's team on this assignment. */}
          <li><a href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/moj-tim`)} data-testid="work-team-link">{workTeamText.title}{ICONS.arrow}</a></li>
          {/* PROC-DODATAK-WORD: the way to link one Word document to this assignment. */}
          <li><a href={appHref(base, addinWordPath(assignmentId))} data-testid="addin-word-link">{addinWordText.title}{ICONS.arrow}</a></li>
          {/* WEB-V19-RECENZIJA-STUDENT: the way into the anonymous peer review of this assignment. */}
          <li><a href={appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova`)} data-testid="peer-review-link">{peerReviewText.title}{ICONS.arrow}</a></li>
        </ul>
      ) : null}
    />
  );
}
