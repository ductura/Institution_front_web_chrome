"use client";

// EF-101: the student's "Datumi" section. The mentor sees the same dates on the work's timeline, so the
// section answers only the student. A read that fails makes the whole list unavailable: a shorter list would
// read as "there is no such date".
import { createApi } from "@/client/api";

import { readStudentMilestones } from "../../../../../../src/client/milestone-submit";
import { useRegion } from "../../settings/region/use-region";
import type { SectionRead, SectionViewProps, ThesisRole, ThesisSectionDef } from "../model";
import { readStage } from "../stage/read";
import { showDate } from "../stages-student/model";
import styles from "./dates.module.css";
import { datesHr as t } from "./messages.hr";
import { dateEntries, type DateEntry, type WorkDates } from "./model";

export async function readDates(
  documentId: string,
  role: ThesisRole,
  call: ReturnType<typeof createApi> = createApi(),
): Promise<SectionRead<readonly DateEntry[]>> {
  if (role !== "student") return { kind: "notFound" };
  const [stages, works, stage] = await Promise.all([
    readStudentMilestones(documentId, call),
    call("student-work.works.get", { params: undefined, query: undefined, body: undefined }),
    readStage(call, documentId),
  ]);
  // The stage route answers 404 for a work outside a mentorship: then there is no thesis to date.
  if (stage.kind === "notFound") return { kind: "notFound" };
  if (!stages.ok) return stages.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
  if (!works.ok || stage.kind !== "ok") return { kind: "unavailable" };
  const own = works.body.works.find((w) => w.workId === documentId);
  const work: WorkDates | null = own ? { dueAt: own.dueAt, submittedAt: own.submittedAt } : null;
  const entries = dateEntries(stages.body.milestones, work, stage.view.defenseAt);
  return entries.length === 0 ? { kind: "empty" } : { kind: "ready", value: entries };
}

function DatesView({ value }: SectionViewProps<readonly DateEntry[]>) {
  const region = useRegion("hr");
  const isDeadline = (entry: DateEntry) => entry.label === "stageDue" || entry.label === "workDue";
  return (
    <ol className={styles.list}>
      {value.map((entry) => (
        <li key={entry.key} data-testid={`date-${entry.key}`}>
          <time dateTime={entry.at}>{showDate(entry.at, region, isDeadline(entry))}</time> <strong>{t.kinds[entry.kind]}</strong>
          <div>{t[entry.label]}{entry.title ? `: ${entry.title}` : ""}</div>
        </li>
      ))}
    </ol>
  );
}

export const section: ThesisSectionDef<readonly DateEntry[]> = {
  id: "dates",
  order: 25,
  title: t.title,
  read: (documentId, role) => readDates(documentId, role),
  View: DatesView,
};
