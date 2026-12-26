"use client";

// E-5 as the prototype has it: the seven states are inline (no dialogs), the
// code can arrive in ?kod (R-10) and the field takes the focus (R-17).
import { Button, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { courseHref } from "./course-read.ts";
import { enroll, type EnrollResult } from "./enroll.ts";
import { studentHostHr as t } from "../i18n/messages.hr.ts";

import { QR_LINK_MAX, extractEnrolCode } from "../../shared/enrol-code";
import type { PreviewCourse } from "./confirm";
import styles from "./Enrol.module.css";
import { EnrolDesk } from "./EnrolDesk";
import { enrolText } from "./messages.hr";
import { codeFromQuery, enrolErrorPlace } from "./model";

const e = t.student.enroll;

export default function EnrolForm({ signInHref, navigate, preview, onEnrolled, onStaffEnrolled }: {
  signInHref: string;
  navigate: (href: string, replace?: boolean) => void;
  /** STE-UPS-1: names the course before the enrolment; without it the form enrols straight away. */
  preview?: PreviewCourse;
  /** ARH-B1a: a person without a confirmed role reads the session again once the code holds, instead of opening the course. */
  onEnrolled?: () => void;
  /** IDN-17: a signed-in person without the student role; after enrolment the session has to be read again. */
  onStaffEnrolled?: (courseId: string) => void;
}) {
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<EnrollResult | null>(null);
  const [confirming, setConfirming] = useState<{ code: string; courseName: string } | null>(null);
  const busy = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const preset = codeFromQuery(window.location.search);
    if (preset) setCode(preset);
    form.current?.querySelector("input")?.focus({ preventScroll: true });
  }, []);

  // R-17: after every change of state that shows the form again (a refusal, "another course") the field has the focus.
  useEffect(() => {
    if (result === null || !("courseId" in result)) form.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [result]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    // One field: a pasted link of the QR code gives its code.
    const typed = extractEnrolCode(code) ?? "";
    if (preview) {
      const seen = await preview(typed);
      if (seen.kind === "found") {
        setConfirming({ code: typed, courseName: seen.courseName });
        busy.current = false;
        setSending(false);
        return;
      }
      setResult(seen);
      busy.current = false;
      setSending(false);
      return;
    }
    await run(typed);
  }

  async function run(typed: string) {
    busy.current = true;
    setSending(true);
    const next = await enroll(typed);
    setResult(next);
    if (onEnrolled && "courseId" in next) {
      onEnrolled();
      return;
    }
    if (onStaffEnrolled && (next.kind === "enrolled" || next.kind === "noAssignment")) {
      onStaffEnrolled(next.courseId);
      return;
    }
    if (next.kind === "enrolled") {
      navigate(courseHref(next.courseId), true);
      return;
    }
    busy.current = false;
    setSending(false);
  }

  if (confirming) {
    return (
      <EnrolDesk course={confirming.courseName}>
        <h2>{enrolText.confirmTitle}</h2>
        <p className={styles.say} role="status">{enrolText.confirmQuestion.replace("{course}", confirming.courseName)}</p>
        <div className={styles.actions}>
          <Button busy={sending} onClick={() => { const c = confirming.code; setConfirming(null); void run(c); }}>{enrolText.confirmYes}</Button>
          <Button tone="secondary" onClick={() => { setConfirming(null); setCode(""); }}>{enrolText.confirmNo}</Button>
        </div>
      </EnrolDesk>
    );
  }
  const typed = extractEnrolCode(code) ?? "";
  if (result?.kind === "enrolled" || (onStaffEnrolled && result?.kind === "noAssignment")) return <EnrolDesk code={typed}><p className={styles.say} role="status">{e.opening}</p></EnrolDesk>;
  const courseId = result && "courseId" in result ? result.courseId : null;
  // PD-5: only the sentence and the button.
  if (result?.kind === "alreadyEnrolled" && onStaffEnrolled) {
    return (
      <EnrolDesk code={typed}>
        <p className={styles.say} role="status">{enrolText.staffAlready}</p>
        <div className={styles.actions}><Button tone="secondary" onClick={() => { setResult(null); setCode(""); }}>{enrolText.another}</Button></div>
      </EnrolDesk>
    );
  }
  if (result?.kind === "alreadyEnrolled" && courseId) {
    return (
      <EnrolDesk code={typed}>
        <p className={styles.say} role="status">{enrolText.alreadyEnrolled}</p>
        <div className={styles.actions}><Button onClick={() => navigate(courseHref(courseId))}>{enrolText.openAssignment}</Button></div>
      </EnrolDesk>
    );
  }
  // PD-6: enrolled, but no open assignment yet.
  if (result?.kind === "noAssignment") {
    return (
      <EnrolDesk code={typed}>
        <p className={styles.say} role="status">{enrolText.noAssignment}</p>
        <div className={styles.actions}><Button tone="secondary" onClick={() => { setResult(null); setCode(""); }}>{enrolText.another}</Button></div>
      </EnrolDesk>
    );
  }
  const error = enrolErrorPlace(result);
  return (
    <EnrolDesk code={typed.slice(0, 32)}>
      <form ref={form} className={styles.step} aria-busy={sending || undefined} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <TextField
            label={e.label}
            error={error.field ?? undefined}
            busy={sending}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={QR_LINK_MAX}
            placeholder={enrolText.codePlaceholder}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <Button type="submit" busy={sending}>{sending ? e.sending : e.submit}</Button>
        </div>
        {sending ? <p className={styles.quiet} role="status">{enrolText.sendingStatus}</p> : null}
        {error.form === null ? null : <p className={styles.error} role="alert">{error.form}</p>}
        {result?.kind === "signedOut" ? <p><a href={signInHref}>{t.student.signIn}</a></p> : null}
        <p className={styles.quiet}>{enrolText.hint}</p>
      </form>
    </EnrolDesk>
  );
}
