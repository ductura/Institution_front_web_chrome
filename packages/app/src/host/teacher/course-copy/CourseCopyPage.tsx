"use client";

import { Button, Select, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { signInHref } from "@/client/api";
import { appHref } from "@/components/shell/nav";
import type { TeacherCourse, TeacherCoursesRead } from "@/components/teacher/teacher-courses-read";
import { formatDateTimeHr } from "@/lib/i18n/hr";
import { useHost } from "../../context";
import { PageHead, TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import { courseCopyPort, type CopyResult, type CourseCopyPort } from "./client";
import { courseCopyMessages as t } from "./messages.hr";
import { courseCopyPath, DEFAULT_SHIFT_DAYS, MAX_SHIFT_DAYS, newAssignmentPath, parseShiftDays, shiftDeadline, targetsOf } from "./model";

const courseLabel = (course: TeacherCourse) => course.name + ", " + course.academicYear;

export default function CourseCopyPage({ courseId, port = courseCopyPort }: { courseId: string; port?: CourseCopyPort }) {
  const { base } = useHost();
  const [read, setRead] = useState<TeacherCoursesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setRead(null);
    void port.read().catch(() => ({ kind: "unavailable" } as const)).then((result) => {
      if (current) setRead(result);
    });
    return () => { current = false; };
  }, [courseId, port, attempt]);
  const href = (path: string) => appHref(base, path);
  const signIn = signInHref(href(courseCopyPath(courseId)));
  const teacherRead: TeacherRead<TeacherCourse[]> | null =
    read?.kind === "ready" ? { kind: "ready", value: read.courses } : read?.kind === "signedOut" ? null : read;
  if (read?.kind === "signedOut") return <>
    <PageHead title={t.title} lead={t.lead} />
    <p role="status">{t.errors.signedOut} <a href={signIn}>{t.signIn}</a></p>
  </>;
  return <TeacherPage title={t.title} lead={t.lead} loading={t.loading} read={teacherRead}
    retry={() => setAttempt((n) => n + 1)} unavailable={t.unavailable} retryLabel={t.retryRead}
    ready={(courses) => {
      const source = courses.find((course) => course.id === courseId.toLowerCase());
      return <section className="card">
        {source === undefined ? <p role="alert">{t.errors.missing}</p>
          : <CopyForm key={source.id} source={source} targets={targetsOf(courses, source.id)} port={port} href={href} signIn={signIn} />}
        <p><a href={href("/nastavnik")}>{t.back}</a></p>
      </section>;
    }} />;
}

function CopyForm({ source, targets, port, href, signIn }: {
  source: TeacherCourse; targets: readonly TeacherCourse[]; port: CourseCopyPort;
  href: (path: string) => string; signIn: string;
}) {
  const [targetId, setTargetId] = useState("");
  const [days, setDays] = useState(String(DEFAULT_SHIFT_DAYS));
  const [result, setResult] = useState<CopyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<string | null>(null);
  const inFlight = useRef(false);
  const shift = parseShiftDays(days);
  const locked = result?.kind === "unconfirmed" || result?.kind === "conflict";
  const canSubmit = !busy && shift !== null && targets.some((course) => course.id === targetId)
    && result?.kind !== "conflict" && result?.kind !== "signedOut" && result?.kind !== "copied";

  function changed() {
    requestKey.current = null;
    setResult(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !canSubmit || shift === null) return;
    inFlight.current = true;
    setBusy(true);
    try {
      // The exact same target, shift and key are kept while the server's outcome is uncertain.
      const key = requestKey.current ??= crypto.randomUUID();
      setResult(await port.copy(source.id, { targetCourseId: targetId, shiftDays: shift, requestKey: key }));
    } catch {
      setResult({ kind: "unconfirmed" });
    } finally {
      inFlight.current = false;
      setBusy(false);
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
    </> : targets.length === 0 ? <p role="status">{t.noTarget}</p>
      : source.assignments.length === 0 ? <p role="status">{t.noAssignments}</p>
      : <form onSubmit={submit}>
        <Select label={t.target} placeholder={t.chooseTarget} value={targetId} disabled={busy || locked}
          options={targets.map((course) => ({ value: course.id, label: courseLabel(course) }))}
          onChange={(event) => { setTargetId(event.target.value); changed(); }} />
        <TextField type="number" label={t.shift} min={0} max={MAX_SHIFT_DAYS} step={1} value={days}
          disabled={busy || locked} hint={t.shiftHint} error={shift === null ? t.invalidShift : undefined}
          onChange={(event) => { setDays(event.target.value); changed(); }} />
        <p>{t.excluded}</p>
        <div className="tbl" tabIndex={0} role="region" aria-label={t.preview}>
          <table>
            <caption>{t.preview}</caption>
            <thead><tr><th scope="col">{t.assignment}</th><th scope="col">{t.oldDue}</th><th scope="col">{t.newDue}</th></tr></thead>
            <tbody>{source.assignments.map((task) => {
              const next = shift === null ? null : shiftDeadline(task.dueAt, shift);
              return <tr key={task.id}>
                <th scope="row">{task.title}</th>
                <td>{formatDateTimeHr(task.dueAt)}</td>
                <td>{next === null ? t.noDate : formatDateTimeHr(next)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        {result !== null && !busy && <p role="alert">{t.errors[result.kind]}
          {result.kind === "signedOut" && <> <a href={signIn}>{t.signIn}</a></>}
        </p>}
        <div className="acts">
          <Button type="submit" disabled={!canSubmit} busy={busy}>
            {busy ? t.pending : result?.kind === "unconfirmed" ? t.retryCopy : t.confirm}
          </Button>
        </div>
      </form>}
  </>;
}
