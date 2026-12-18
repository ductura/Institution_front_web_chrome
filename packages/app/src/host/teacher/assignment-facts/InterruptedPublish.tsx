"use client";

import { LinkArrow } from "@ductura/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { createApi, goToSignIn } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { appHref } from "@/components/shell/nav";
import { readTeacherCourses, type TeacherCoursesCall } from "@/components/teacher/teacher-courses-read";
import { useHost } from "../../context";
import cardStyles from "../assignment-card/AssignmentCards.module.css";
import { publishHr } from "../publish/messages.hr";
import { takePublished } from "../publish/published-handoff";
import { TeacherToastRegion, useTeacherToasts } from "../toast";
import { assignmentFactsMessages as text } from "./messages.hr";
import { interruptedOf, publishedIn } from "./model";
import { markPublishCreated, readPublishAttempt, readPublishSession, samePublishSession, type PublishAttempt, type PublishSession } from "./publish-recovery";

/** Check an interrupted creation on the courses page or after reloading the form. */
export function InterruptedPublish({ onChecked, attempt }: {
  onChecked?: () => void;
  attempt?: PublishAttempt & { courseId: string; session: PublishSession };
}) {
  const { base } = useHost();
  const pathname = usePathname();
  const search = useSearchParams();
  const which = attempt ? { courseId: attempt.courseId, title: attempt.title, recoveryId: attempt.id } : interruptedOf(search);
  const fromForm = attempt !== undefined;
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [completed, setCompleted] = useState<{ id: string; session: PublishSession } | null>(
    attempt?.assignmentId ? { id: attempt.assignmentId, session: attempt.session } : null,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { toasts, show, dismiss } = useTeacherToasts();

  // NAS-19: the form came back to the courses after all writes were confirmed.
  useEffect(() => { if (!fromForm && takePublished()) show(publishHr.published); }, [fromForm, show]);
  useEffect(() => {
    const watch = watchSessionEnd(completed?.session.mark ?? null, () => {
      setCompleted(null);
    });
    return watch.close;
  }, [completed]);

  async function check() {
    if (busy || which === null) return;
    setBusy(true);
    setFailed(false);
    const { courseId, recoveryId } = which;
    const route = appHref(base, pathname);
    const formCourse = search.get("kolegij");

    // History can change before Next publishes new navigation values to this component.
    function currentParams(): URLSearchParams | null {
      if (!mounted.current || window.location.pathname !== route) return null;
      const params = new URLSearchParams(window.location.search);
      if (fromForm) return params.get("kolegij") === formCourse ? params : null;
      const current = interruptedOf(params);
      return current?.courseId === courseId && current.recoveryId === recoveryId ? params : null;
    }

    try {
      if (!currentParams()) return;
      const session = recoveryId ? await readPublishSession() : null;
      if (!currentParams()) return;
      if (recoveryId && (!session || (attempt && !samePublishSession(attempt.session, session)))) {
        return setFailed(true);
      }
      const saved = session && courseId ? readPublishAttempt(session, courseId) : null;
      const read = await readTeacherCourses(createApi() as unknown as TeacherCoursesCall);
      if (!currentParams()) return;
      if (read.kind === "signedOut") return goToSignIn(appHref(base, "/nastavnik/moji-kolegiji"));
      if (read.kind !== "ready") return setFailed(true);
      onChecked?.();
      if (!session || !courseId || !recoveryId || saved?.id !== recoveryId) return void show(text.checkedUnknown);
      // Verify that the list and the cached attempt still belong to the same live session.
      const current = await readPublishSession();
      const params = currentParams();
      if (!params) return;
      if (!samePublishSession(session, current)) return setFailed(true);

      const found = publishedIn(read.courses, courseId, saved.requestKey);
      if (found === null) return void show(text.checkedUnknown);
      markPublishCreated(session, courseId, recoveryId, found.id);
      setCompleted({ id: found.id, session });
      if (fromForm) return;
      for (const field of ["objava", "kolegij", "zadatak", "pokusaj"]) params.delete(field);
      const query = params.toString();
      const url = route + (query ? `?${query}` : "") + window.location.hash;
      window.history.replaceState(null, "", url);
      show(text.checkedPublished);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <>
      {which !== null && completed === null && (
        <div className={cardStyles.banner} role="status">
          <p><b>{text.interruptedTitle(attempt?.title ?? (which.recoveryId === null ? which.title : null))}</b> {text.interruptedBody}</p>
          {failed && <p role="alert" className="err">{text.checkUnavailable}</p>}
          <div className="acts">
            <button type="button" className="btn secondary" disabled={busy} onClick={() => void check()}>{busy ? text.checking : text.check}</button>
          </div>
        </div>
      )}
      {completed !== null && (
        <>
          {attempt && <p role="status"><span>{text.checkedPublished}</span>{" "}<b>{attempt.title}</b></p>}
          <p className="note">
            {text.checkSettings}{" "}
            <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(completed.id)}/uredi`)}>{text.openSettings}<LinkArrow /></a>
          </p>
          <p className="note">{text.templateUnknown}</p>
        </>
      )}
      <TeacherToastRegion toasts={toasts} onDismiss={dismiss} />
    </>
  );
}
