"use client";

import { Button, Dialog, LinkArrow, Select } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { signInHref, type ApiResult } from "@/client/api";
import type { TeacherCoursesRead } from "@/components/teacher/teacher-courses-read";
import { useRegion } from "../../settings/region/use-region";
import { useRequestKey } from "../../shared/actions/request-key";
import type { AnyAnswer } from "../../shared/actions/write-outcome";
import { wordRangeHr } from "@/lib/i18n/length-line";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { copyAssignment, readCopyCourses, type CopyResult } from "./client";
import { assignmentCopyMessages as t } from "./messages.hr";
import styles from "./assignment-copy.module.css";

const teacher = messagesHr.teacher;
type Current = Extract<ApiResult<"institution.assignment.get">, { ok: true }>["body"];
const REFUSED = { signedOut: 401, forbidden: 403, missing: 404, conflict: 409, invalid: 422 } as const;

/** The outcome in the terms of the shared request key: what the server settled, refused, or left unknown. */
const answerOf = ({ kind }: CopyResult): AnyAnswer => (kind === "copied" ? { ok: true }
  : kind === "unconfirmed" ? { ok: false, status: 0, code: kind } : { ok: false, status: REFUSED[kind], code: kind });
const editPath = (id: string) => `/nastavnik/zadatak/${encodeURIComponent(id)}/uredi`;

function CopyPreview({ current }: { current: Current }) {
  const region = useRegion("hr");
  const range = wordRangeHr({ min: current.wordMin, max: current.wordMax });
  const purposes = current.aiPurposes.map((purpose) => teacher.tools.purposes[purpose]);
  return (
    <>
      <div className={styles.title}>
        <h3>{current.title}</h3>
        <span>{t.version} {current.versionNo}</span>
      </div>
      <dl className={styles.preview}>
        <dt>{teacher.assignment.opensAt}</dt><dd>{region.dateTime(current.opensAt)}</dd>
        <dt>{teacher.assignment.dueAt}</dt><dd>{region.deadline(current.dueAt)}</dd>
        {range && <><dt>{teacher.newVersion.fields.wordRange}</dt><dd>{range}</dd></>}
      </dl>
      <details className={styles.more}>
        <summary>{t.settings}</summary>
        <p className={styles.instructions}>{current.instructions.trim() ? current.instructions : teacher.newVersion.empty}</p>
        <dl className={styles.preview}>
          <dt>{teacher.course.policy}</dt><dd>{teacher.course.policies[current.aiPolicy]}</dd>
          <dt>{teacher.tools.allowed}</dt>
          <dd>{purposes.length ? <ul>{purposes.map((text) => <li key={text}>{text}</li>)}</ul> : teacher.newVersion.noPurposes}</dd>
          <dt>{t.importLabel}</dt><dd>{current.importAllowed ? t.importAllowed : t.importForbidden}</dd>
        </dl>
      </details>
    </>
  );
}

export function AssignmentCopy({ current, href, startOpen = false }: {
  current: Current; href: (path: string) => string;
  /** NZ-1: "Kopiraj zadatak" on the course card comes here with `?kopiraj=1` and the dialog open. */
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState<TeacherCoursesRead | null>(null);
  const [courseId, setCourseId] = useState("");
  const [copy, setCopy] = useState<CopyResult | null>(null);
  const [pending, setPending] = useState(false);
  const [keepTarget, setKeepTarget] = useState(false);
  const inFlight = useRef(false);
  const loadId = useRef(0);
  // An uncertain reply keeps the key for the same course, also when the page is left and opened again.
  const send = useRequestKey(`teacher.assignment-copy.post.${current.assignmentId}`, { courseId });

  async function loadCourses() {
    const id = ++loadId.current;
    setRead(null);
    const result = await readCopyCourses();
    if (id === loadId.current) setRead(result);
  }

  function show() {
    if (!keepTarget || copy?.kind === "copied") {
      setCopy(null);
      setKeepTarget(false);
      setCourseId("");
      void loadCourses();
    }
    setOpen(true);
  }

  async function submit() {
    if (!courseId || inFlight.current || copy?.kind === "copied") return;
    inFlight.current = true;
    setPending(true);
    let result = { kind: "unconfirmed" } as CopyResult;
    await send(async (requestKey) => {
      result = await copyAssignment(current.assignmentId, courseId, requestKey);
      return answerOf(result);
    });
    // On an uncertain reply the target stays too. After a conflict the server never takes this key again, so the choice is free.
    if (result.kind === "unconfirmed") setKeepTarget(true);
    if (result.kind === "conflict") setKeepTarget(false);
    setCopy(result);
    setPending(false);
    inFlight.current = false;
  }

  const started = useRef(false);
  useEffect(() => {
    if (!startOpen || started.current) return;
    started.current = true;
    show();
    // Once, on the first draw: `show` is a fresh closure each render.
  }, [startOpen]);

  const done = copy?.kind === "copied";
  const signedOut = read?.kind === "signedOut" || copy?.kind === "signedOut";
  const readError = read && read.kind !== "ready" ? t.errors[read.kind] : undefined;
  const error = copy && copy.kind !== "copied" ? t.errors[copy.kind] : readError;
  const courses = read?.kind === "ready" ? read.courses : [];

  const target = courses.find((course) => course.id === courseId);

  function close() {
    if (!inFlight.current) setOpen(false);
  }

  return (
    <>
      <p><Button tone="quiet" onClick={show}>{t.title}</Button></p>
      <Dialog open={open} title={t.title} onClose={close} dismissible={!pending} error={pending ? undefined : error}
        actions={<>
          <Button tone="quiet" onClick={close} disabled={pending}>{t.close}</Button>
          {read?.kind === "unavailable" && <Button onClick={loadCourses}>{messagesHr.teacherCourses.retry}</Button>}
          {!done && courses.length > 0 && (
            <Button className={styles.confirm} onClick={submit} busy={pending} disabled={!courseId || signedOut}>
              {pending ? t.pending : copy?.kind === "unconfirmed" ? t.retry : t.confirm}
            </Button>
          )}
        </>}>
        {copy?.kind === "copied" ? <>
          <p role="status">{t.success}</p>
          <h3>{current.title}</h3>
          {target && <p>{target.name}, {target.academicYear}</p>}
          <p>{t.review}</p>
          <p><a href={href(editPath(copy.id))}>{t.openCopy}<LinkArrow /></a></p>
        </> : <>
          <CopyPreview current={current} />
          {read === null && <p role="status">{t.loading}</p>}
          {read?.kind === "ready" && (courses.length === 0 ? <p role="status">{t.empty}</p> :
            <Select label={t.course} placeholder={t.choose} value={courseId} disabled={pending || keepTarget}
              onChange={(event) => {
                setCourseId(event.target.value);
                setCopy(null);
              }}
              options={courses.map(({ id, name, academicYear }) => ({ value: id, label: `${name}, ${academicYear}` }))} />)}
          {signedOut && <p><a href={signInHref(href(editPath(current.assignmentId)))}>{t.signIn}<LinkArrow /></a></p>}
          <div className={styles.note}><p>{t.scope}</p><p>{t.excluded}</p></div>
        </>}
      </Dialog>
    </>
  );
}
