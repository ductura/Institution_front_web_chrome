"use client";

// WEB-2122 (PARITET EditorPageWork dio 2): consultations and grading criteria of the Mentor card.
// The caller owns the transports (`slotsCall`, `criteriaCall`) and the role; this file reaches the server
// only through the shared client in src/client.
// ED-RAD-POPIS: the three parts are rows of the Rad tab (as in the sample); each opens its part, unchanged, in a dialog,
// and a part reads from the server only once its dialog is open.
import { Dialog } from "@ductura/ui";
import { useEffect, useState } from "react";

import { CONSULT_EVENT, takeConsult } from "../../right/consult-request";

import type { SlotsApi } from "../../../../../../../src/client/consultation-slots";
import type { StudentCriteriaCall } from "../../../../../../../src/client/student-working-criteria";
import type { CriteriaCall } from "../../../../../../../src/client/teacher-working-criteria";

import type { OglGlyph } from "../../../../../../../src/components/editor/ogl-dialog/glyphs.ts";
import { lazyPart } from "../../../lazy-part";
import { WorkRow } from "../review/WorkRow";
import type { Role } from "./consult-model";
import { consultHr as t } from "./messages.hr";

const ConsultCriteria = lazyPart(() => import("./ConsultCriteria").then((m) => m.ConsultCriteria));
const ConsultRecords = lazyPart(() => import("./ConsultRecords").then((m) => m.ConsultRecords));
const ConsultSlots = lazyPart(() => import("./ConsultSlots").then((m) => m.ConsultSlots));
const StudentCriteria = lazyPart(() => import("./StudentCriteria").then((m) => m.StudentCriteria));

export type ConsultPanelProps = {
  documentId: string;
  role: Role;
  /** The revision a new record refers to. */
  revision: number;
  slotsCall: SlotsApi | null;
  /** Null until the server's working-criteria operations exist: the card says "nedostupno". */
  criteriaCall: CriteriaCall | null;
  /** ED-35: the student's read of each teacher's criteria (student.working-criteria.get); null says "nedostupno". */
  studentCriteriaCall?: StudentCriteriaCall | null;
  onSessionEnd?: () => void;
  /** The assignment has a rubric: it replaces the working criteria (WEB-V17-DORADE). */
  byRubric?: boolean;
  /** D16 (mentor2: hidden after the submission): a submitted work asks for no new consultation. */
  submitted?: boolean;
};

type Part = "slots" | "records" | "criteria";
const ICONS: Record<Part, OglGlyph> = { slots: "Users", records: "FileText", criteria: "ListChecks" };

export function ConsultPanel({ documentId, role, revision, slotsCall, criteriaCall, studentCriteriaCall, onSessionEnd, byRubric, submitted }: ConsultPanelProps) {
  const [open, setOpen] = useState<Part | null>(null);
  // The Mentor tab's two icons ask for "Konzultacije" or "Zapisnici konzultacija"; the request may come before this mounts.
  useEffect(() => {
    const take = () => { const part = takeConsult(); if (part) setOpen(part); };
    take();
    document.addEventListener(CONSULT_EVENT, take);
    return () => document.removeEventListener(CONSULT_EVENT, take);
  }, []);
  const close = () => setOpen(null);
  const part = (key: Part) => <WorkRow key={key} icon={ICONS[key]} title={t.rows[key].title} meta={t.rows[key].meta} onClick={() => setOpen(key)} />;
  return (
    <div data-consult-panel="" role="group" aria-label={t.rows.slots.title}>
      {part("slots")}
      {part("records")}
      {part("criteria")}
      {open === "slots" && <Dialog sheet open title={t.rows.slots.title} onClose={close}>
        <ConsultSlots documentId={documentId} role={role} call={slotsCall} onSessionEnd={onSessionEnd} readOnly={submitted} />
      </Dialog>}
      {open === "records" && <Dialog sheet open title={t.rows.records.title} onClose={close}>
        <ConsultRecords documentId={documentId} role={role} revision={revision} />
      </Dialog>}
      {open === "criteria" && <Dialog sheet open title={t.rows.criteria.title} onClose={close}>
        {role === "student" && !byRubric
          ? <StudentCriteria documentId={documentId} call={studentCriteriaCall ?? null} onSessionEnd={onSessionEnd} />
          : <ConsultCriteria documentId={documentId} role={role} call={criteriaCall} onSessionEnd={onSessionEnd} byRubric={byRubric} />}
      </Dialog>}
    </div>
  );
}
