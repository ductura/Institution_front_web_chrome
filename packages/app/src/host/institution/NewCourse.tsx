"use client";

import { Button, Dialog, Select, TextArea, TextField } from "@ductura/ui";
import { useRef, useState } from "react";

import { messagesHr } from "@/lib/i18n/messages.hr";

import styles from "./InstitutionPanels.module.css";
import { newCourseMessages as t } from "./messages.hr";
import {
  AI_POLICIES, checkNewCourse, createCourse, formYears, NAME_MAX,
  type CreateOutcome, type FieldErrors, type NewCourseFields,
} from "./new-course";
import { PlainSection } from "./Plain";
import { RowAction } from "./RowAction";
import type { TeacherRoles } from "./reads";
import { displayName, yearLabel } from "./views";

type Teachers = TeacherRoles["confirmed"];
const policies = messagesHr.facultyRuleVersions.policies;

export const EMPTY_COURSE: NewCourseFields = { name: "", academicYear: "", aiPolicy: AI_POLICIES[0], holderId: "", groups: "" };

type Failure = Exclude<CreateOutcome, { kind: "created" }>["kind"];
/** What the form says after the server's answer, or "" when there is nothing to say. */
export const failureLine = (kind: Failure): string => t.outcome[kind];

type FormState = {
  fields: NewCourseFields;
  errors: FieldErrors;
  working: boolean;
  failure: Failure | null;
  set: (key: keyof NewCourseFields) => (event: { target: { value: string } }) => void;
  send: () => Promise<void>;
};

/**
 * The state of one course form. One request at a time; nothing is shown as done before the server says so.
 * `onCreated` gets the created course; any other outcome stays on the form.
 */
export function useCourseForm(initial: NewCourseFields, onCreated: (outcome: Extract<CreateOutcome, { kind: "created" }>) => void, onEnded: () => void): FormState {
  const [fields, setFields] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const inFlight = useRef(false);

  const set: FormState["set"] = (key) => (event) => {
    setFields((now) => ({ ...now, [key]: event.target.value }));
    setErrors((now) => (now[key] === undefined ? now : { ...now, [key]: undefined }));
  };

  const send = async () => {
    if (inFlight.current) return;
    setFailure(null);
    const checked = checkNewCourse(fields);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    setErrors({});
    inFlight.current = true;
    setWorking(true);
    const outcome = await createCourse(fields);
    inFlight.current = false;
    setWorking(false);
    if (outcome.kind === "created") {
      setFields(initial);
      onCreated(outcome);
      return;
    }
    if (outcome.kind === "invalid" && outcome.errors !== undefined) setErrors(outcome.errors);
    if (outcome.kind === "unauthorized") onEnded();
    setFailure(outcome.kind);
  };

  return { fields, errors, working, failure, set, send };
}

type FieldsProps = {
  form: FormState;
  years: readonly string[];
  teachers: Teachers | null;
  unnamed: string;
};

/** The five fields of the form, the same for a new course and for a course of the next year. */
function CourseFields({ form, years, teachers, unnamed }: FieldsProps) {
  const { fields, errors, working, set } = form;
  const message = (key: keyof FieldErrors) => (errors[key] === undefined ? undefined : t.errors[errors[key]]);
  const known = teachers?.some((teacher) => teacher.personId === fields.holderId) ?? false;
  return (
    <>
      <TextField label={t.name} hint={t.nameHint} maxLength={NAME_MAX} autoComplete="off" value={fields.name} disabled={working}
        error={message("name")} onChange={set("name")} />
      <Select label={t.academicYear} value={fields.academicYear} disabled={working} error={message("academicYear")}
        options={years.map((year) => ({ value: year, label: yearLabel(year) }))} onChange={set("academicYear")} />
      <Select label={t.aiPolicy} value={fields.aiPolicy} disabled={working} error={message("aiPolicy")}
        options={AI_POLICIES.map((value) => ({ value, label: policies[value] }))} onChange={set("aiPolicy")} />
      {teachers === null ? <p>{t.teachersUnavailable}</p> : teachers.length === 0 ? <p>{t.noTeachers}</p> : (
        <Select label={t.holder} value={known ? fields.holderId : ""} placeholder={t.holderPlaceholder} disabled={working}
          error={message("holderId") ?? (fields.holderId !== "" && !known ? t.nextYear.holderGone : undefined)}
          options={teachers.map((teacher) => ({ value: teacher.personId, label: displayName(teacher.name, unnamed) }))}
          onChange={set("holderId")} />
      )}
      <TextArea label={t.groups} hint={t.groupsHint} value={fields.groups} disabled={working} error={message("groups")}
        onChange={set("groups")} />
    </>
  );
}

type CreatedHandler = (outcome: Extract<CreateOutcome, { kind: "created" }>) => void;

type NewCourseProps = {
  knownYears: readonly string[];
  teachers: Teachers | null;
  unnamed: string;
  onCreated: CreatedHandler;
  onEnded: () => void;
  /** The year the list shows; the form starts there. */
  year: string | null;
};

/** The inline form "Novi kolegij". */
export function NewCourseCard({ knownYears, teachers, unnamed, onCreated, onEnded, year }: NewCourseProps) {
  const years = formYears(knownYears, new Date());
  const initial: NewCourseFields = { ...EMPTY_COURSE, academicYear: year !== null && years.includes(year) ? year : years[0] ?? "" };
  const form = useCourseForm(initial, onCreated, onEnded);
  const disabled = teachers === null || teachers.length === 0;
  return (
    <PlainSection title={t.heading}>
      <p>{t.lead}</p>
      <div className={styles.fields}><CourseFields form={form} years={years} teachers={teachers} unnamed={unnamed} /></div>
      <div role="alert">{form.failure === null ? null : <p>{failureLine(form.failure)}</p>}</div>
      <Button busy={form.working} disabled={disabled} onClick={() => void form.send()}>{form.working ? t.busy : t.submit}</Button>
    </PlainSection>
  );
}

type NextYearProps = {
  courseName: string;
  fields: NewCourseFields;
  knownYears: readonly string[];
  teachers: Teachers | null;
  unnamed: string;
  onCreated: CreatedHandler;
  onEnded: () => void;
  onClose: () => void;
};

/** "Kolegij za sljedeću godinu": the same form, filled from the course, one year on, confirmed once. */
export function NextYearDialog({ courseName, fields, knownYears, teachers, unnamed, onCreated, onEnded, onClose }: NextYearProps) {
  const years = formYears(knownYears, new Date(), [fields.academicYear]);
  const form = useCourseForm(fields, onCreated, onEnded);
  const safe = useRef<HTMLButtonElement>(null);
  const blocked = teachers === null || teachers.length === 0;
  return (
    <Dialog open title={t.nextYear.title} dismissible={!form.working} onClose={onClose} initialFocus={safe}
      error={form.failure === null ? undefined : failureLine(form.failure)}
      actions={(
        <>
          <Button busy={form.working} disabled={blocked} onClick={() => void form.send()}>{form.working ? t.busy : t.submit}</Button>
          <RowAction ref={safe} disabled={form.working} onClick={onClose}>{t.nextYear.cancel}</RowAction>
        </>
      )}>
      <p>{t.nextYear.lead.replace("{name}", courseName).replace("{year}", yearLabel(fields.academicYear))}</p>
      <CourseFields form={form} years={years} teachers={teachers} unnamed={unnamed} />
    </Dialog>
  );
}
