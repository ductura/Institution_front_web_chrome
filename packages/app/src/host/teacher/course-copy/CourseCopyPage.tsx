"use client";

import { Button, Select, TaskCard, TaskCardList, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { signInHref } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { appHref } from "@/components/shell/nav";
import type { TeacherCourse, TeacherCoursesRead } from "@/components/teacher/teacher-courses-read";
import { useRegion } from "../../settings/region/use-region";
import { useHost } from "../../context";
import { leafOf } from "../../student/home/taskCard";
import styles from "./course-copy.module.css";
import { TeacherFrame, TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { courseCopyPort, type CopyDraft, type CopyResult, type CopySession, type CourseCopyPort } from "./client";
import { courseCopyMessages as t } from "./messages.hr";
import { courseCopyPath, DEFAULT_SHIFT_DAYS, MAX_SHIFT_DAYS, newAssignmentPath, parseShiftDays, shiftDeadline, targetsOf } from "./model";

import { clearPendingCopy, pendingCopyKey, persistPendingCopy, readPendingCopy } from "./pending";

type PageRead = Exclude<TeacherCoursesRead, { kind: "ready" }> | { kind: "ready"; courses: TeacherCourse[]; session: CopySession };

const courseLabel = (course: TeacherCourse) => course.name + ", " + course.academicYear;

export default function CourseCopyPage({ courseId, port = courseCopyPort }: { courseId: string; port?: CourseCopyPort }) {
  const { base } = useHost();
  const [read, setRead] = useState<PageRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setRead(null);
    void Promise.all([port.read(), port.session()]).then(([courses, identity]): PageRead => {
      if (courses.kind !== "ready") return courses;
      if (identity.kind !== "ready") return { kind: identity.kind };
      return { ...courses, session: identity.session };
    }).catch(() => ({ kind: "unavailable" } as const)).then((result) => {
      if (current) setRead(result);
    });
    return () => { current = false; };
  }, [courseId, port, attempt]);
  const session = read?.kind === "ready" ? read.session : null;
  useEffect(() => {
    const watch = watchSessionEnd(session?.mark ?? null, () => setRead({ kind: "signedOut" }));
    return watch.close;
  }, [session]);
  const href = (path: string) => appHref(base, path);
  const signIn = signInHref(href(courseCopyPath(courseId)));
  const teacherRead: TeacherRead<TeacherCourse[]> | null =
    read?.kind === "ready" ? { kind: "ready", value: read.courses } : read?.kind === "signedOut" ? null : read;
  if (read?.kind === "signedOut") return <>
    <TeacherFrame title={t.title} lead={t.lead}>
      <p role="status">{t.errors.signedOut} <a href={signIn}>{t.signIn}</a></p>
    </TeacherFrame>
  </>;
  return <TeacherPage title={t.title} lead={t.lead} loading={t.loading} read={teacherRead}
    retry={() => setAttempt((n) => n + 1)} unavailable={t.unavailable} retryLabel={t.retryRead}
    ready={(courses) => {
      const source = courses.find((course) => course.id === courseId.toLowerCase());
      return <section className="card">
        {source === undefined ? <p role="alert">{t.errors.missing}</p>
          : session !== null && <CopyForm key={pendingCopyKey(session, source.id)} source={source}
            targets={targetsOf(courses, source.id)} session={session} port={port} href={href}
            showSignedOut={() => setRead({ kind: "signedOut" })} />}
        <p className={styles.back}><a href={href("/nastavnik/moji-kolegiji")}>{t.back}</a></p>
      </section>;
    }} />;
}

function CopyForm({ source, targets, session, port, href, showSignedOut }: {
  source: TeacherCourse; targets: readonly TeacherCourse[]; session: CopySession; port: CourseCopyPort;
  href: (path: string) => string; showSignedOut: () => void;
}) {
  const region = useRegion("hr");
  const storageKey = pendingCopyKey(session, source.id);
  const [stored] = useState(() => readPendingCopy(storageKey));
  const recovered = stored.kind === "pending" ? stored.draft : null;
  const [targetId, setTargetId] = useState(recovered?.targetCourseId ?? "");
  const [days, setDays] = useState(String(recovered?.shiftDays ?? DEFAULT_SHIFT_DAYS));
  const [result, setResult] = useState<CopyResult | null>(recovered ? { kind: "unconfirmed" } : null);
  const [storageBlocked, setStorageBlocked] = useState(stored.kind === "blocked"
    || (recovered !== null && !targets.some((course) => course.id === recovered.targetCourseId)));
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<CopyDraft | null>(recovered);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const shift = parseShiftDays(days);
  type Task = TeacherCourse["assignments"][number];
  const previewCard = (task: Task, i: number) => {
    const next = shift === null ? null : shiftDeadline(task.dueAt, shift);
    return (
      <TaskCard key={task.id} as="li" slot={i % 6} title={task.title} leaf={next === null ? null : leafOf(next)}
        meta={t.dueLine(region.dateTime(task.dueAt), next === null ? t.noDate : region.dateTime(next))} />
    );
  };
  const locked = pending !== null || storageBlocked;
  const canSubmit = !busy && !storageBlocked && shift !== null && targets.some((course) => course.id === targetId)
    && result?.kind !== "conflict" && result?.kind !== "signedOut" && result?.kind !== "copied";

  function changed() {
    setResult(null);
    setSessionUnavailable(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !canSubmit || shift === null) return;
    inFlight.current = true;
    setBusy(true);
    setSessionUnavailable(false);
    try {
      const current = await port.session().catch(() => ({ kind: "unavailable" } as const));
      if (!mounted.current) return;
      if (current.kind === "unavailable") {
        setSessionUnavailable(true);
        return;
      }
      if (current.kind !== "ready" || current.session.scope !== session.scope || current.session.mark.tag !== session.mark.tag) {
        showSignedOut();
        return;
      }
      const previous = pending;
      const draft = previous ?? { targetCourseId: targetId, shiftDays: shift, requestKey: crypto.randomUUID() };
      if (!persistPendingCopy(storageKey, draft)) {
        setStorageBlocked(true);
        return;
      }
      setPending(draft);
      const outcome = await port.copy(source.id, draft).catch(() => ({ kind: "unconfirmed" } as const));
      // A refused retry does not establish the outcome of an earlier request.
      if (outcome.kind === "copied" || (previous === null && outcome.kind !== "unconfirmed" && outcome.kind !== "conflict")) {
        clearPendingCopy(storageKey, draft);
        if (mounted.current) setPending(null);
      }
      if (mounted.current) {
        if (outcome.kind === "signedOut") showSignedOut();
        else setResult(outcome);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <>
    <p>{t.source}: <strong>{courseLabel(source)}</strong></p>
    {result?.kind === "copied" ? <>
      <p role="status">{result.copies.length === 0 ? t.emptyResult : t.confirmed}</p>
      {result.copies.length > 0 && <>
        <h2>{t.finish}</h2>
        <ul>{result.copies.map((copy, i) => <li key={copy.id}>
          <a href={href(newAssignmentPath(copy.id))}>{source.assignments.find((task) => task.id === copy.sourceId)?.title ?? t.unknownTitle(i + 1)}</a>
        </li>)}</ul>
      </>}
    </> : storageBlocked ? <p role="alert">{t.storageBlocked}</p>
      : targets.length === 0 ? <p role="status">{t.noTarget}</p>
      : source.assignments.length === 0 && !locked ? <p role="status">{t.noAssignments}</p>
      : <form onSubmit={submit}>
        <Select label={t.target} placeholder={t.chooseTarget} value={targetId} disabled={busy || locked}
          options={targets.map((course) => ({ value: course.id, label: courseLabel(course) }))}
          onChange={(event) => { setTargetId(event.target.value); changed(); }} />
        <TextField type="number" label={t.shift} min={0} max={MAX_SHIFT_DAYS} step={1} value={days}
          disabled={busy || locked} hint={t.shiftHint} error={shift === null ? t.invalidShift : undefined}
          onChange={(event) => { setDays(event.target.value); changed(); }} />
        <p>{t.excluded}</p>
        <h2 className={styles.heading}>{t.preview}</h2>
        {source.assignments.length === 0 ? <p className="meta">{t.noAssignments}</p>
          : <div className={styles.cards}><TaskCardList label={t.preview}>{source.assignments.map(previewCard)}</TaskCardList></div>}
        {!busy && sessionUnavailable && <p role="alert">{t.sessionUnavailable}</p>}
        {result !== null && !busy && !sessionUnavailable && <p role="alert">{t.errors[result.kind]}</p>}
        <div className={`acts ${styles.acts}`}>
          <Button type="submit" disabled={!canSubmit} busy={busy}>
            {busy ? t.pending : result?.kind === "unconfirmed" ? t.retryCopy : t.confirm}
          </Button>
        </div>
      </form>}
  </>;
}
