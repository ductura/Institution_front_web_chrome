import type { createApi } from "@/client/api";
import type { MigrationOperations } from "@/client/migration-contract-types.generated";
import { readAssignmentVersion } from "@/client/teacher-assignment";

import { consultHr } from "../editor/work/consult/messages.hr";

type Api = ReturnType<typeof createApi>;
type Level = { label: string; descriptor: string };
export type ExerciseCriterion = { id: string; title: string; levels: readonly Level[] };
type PublicationOperation = MigrationOperations["teacher.exercise-rubric-publication.put"];
export type PublicationInput = PublicationOperation["body"];
export type ExerciseLevel = PublicationInput["selectedLevels"][number]["level"];
export type Publication = NonNullable<MigrationOperations["student.exercise-rubric-publication.get"]["success"]["body"]["publication"]>;
type Failure = { kind: "signedOut" | "notFound" | "unavailable" };
export const FEEDBACK_MAX = 2_000;

const defaultCriteria: readonly ExerciseCriterion[] = Object.entries(consultHr.criteria.names).map(([id, title]) => ({
  id,
  title,
  levels: Object.values(consultHr.criteria.assessments).map((label) => ({ label, descriptor: "" })),
}));
const criterionId = /^[a-z0-9][a-z0-9_-]{0,31}$/u;
const bidi = /[\u202A-\u202E\u2066-\u2069]/u;

export function feedbackOf(value: string): string | null | undefined {
  const text = value.normalize("NFC").trim();
  if (/\p{Cc}/u.test(value.replace(/[\n\t]/gu, "")) || bidi.test(value) || Array.from(text).length > FEEDBACK_MAX) {
    return undefined;
  }
  return text === "" ? null : text;
}

function failure(status: number): Failure {
  return { kind: status === 401 ? "signedOut" : status === 404 ? "notFound" : "unavailable" };
}

function validVersion(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

function definition(version: number, criteria: readonly ExerciseCriterion[] | null): readonly ExerciseCriterion[] | null {
  if (!validVersion(version)) return null;
  if (version === 0) return criteria === null ? defaultCriteria : null;
  if (!Array.isArray(criteria) || criteria.length === 0 || criteria.length > 12) return null;
  if (!criteria.every((criterion) => criterion && typeof criterion.id === "string" && criterionId.test(criterion.id)
    && typeof criterion.title === "string" && criterion.title.trim().length > 0
    && Array.isArray(criterion.levels) && criterion.levels.length === 3
    && criterion.levels.every((level: Level) => level && typeof level.label === "string"
      && typeof level.descriptor === "string"))) return null;
  return new Set(criteria.map(({ id }) => id)).size === criteria.length ? criteria : null;
}

type TeacherRead = Failure | { kind: "hidden" | "definitionDenied" } | {
  kind: "ready"; version: number; criteria: readonly ExerciseCriterion[];
};

/** Practice status is authoritative and checked before any publication controls are shown. */
export async function readTeacherExerciseRubric(call: Api, documentId: string): Promise<TeacherRead> {
  try {
    const work = await call("teacher.work.get", { params: { documentId }, query: undefined, body: undefined });
    if (!work.ok) return work.status === 404 ? { kind: "hidden" } : failure(work.status);
    if (work.body.documentId !== documentId || typeof work.body.assignmentId !== "string") return { kind: "unavailable" };
    const assignmentId = work.body.assignmentId;
    const assignment = await readAssignmentVersion(assignmentId, call);
    if (assignment.kind === "signedOut") return { kind: "signedOut" };
    if (assignment.kind !== "ready") return assignment.kind === "notFound" ? { kind: "hidden" } : { kind: "unavailable" };
    if (assignment.value.isPractice !== true) return { kind: "hidden" };

    const rubric = await call("teacher.assignment-rubric.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (!rubric.ok) return rubric.status === 404 ? { kind: "definitionDenied" } : failure(rubric.status);
    const { version, criteria } = rubric.body;
    const checked = definition(version, version === 0 && criteria?.length === 0 ? null : criteria);
    return checked === null ? { kind: "unavailable" } : { kind: "ready", version, criteria: checked };
  } catch {
    return { kind: "unavailable" };
  }
}

type PublishResult = Failure | { kind: "published" | "conflict" | "invalid" };

export async function publishExerciseRubric(call: Api, documentId: string, input: PublicationInput): Promise<PublishResult> {
  try {
    const result = await call("teacher.exercise-rubric-publication.put", {
      params: { documentId }, query: undefined, body: input,
    });
    if (!result.ok) {
      if (result.status === 409) return { kind: "conflict" };
      if (result.status === 422) return { kind: "invalid" };
      return failure(result.status);
    }
    const body = result.body;
    const agreed = body.rubricVersion === input.rubricVersion && body.feedback === input.feedback
      && Array.isArray(body.selectedLevels) && body.selectedLevels.length === input.selectedLevels.length
      && input.selectedLevels.every((selection, index) =>
        selection.criterionId === body.selectedLevels[index]?.criterionId && selection.level === body.selectedLevels[index]?.level)
      && typeof body.publishedAt === "string" && Number.isFinite(Date.parse(body.publishedAt));
    return { kind: agreed ? "published" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export type PublishedRead = Failure | { kind: "empty" } | {
  kind: "ready"; feedback: string | null; selections: readonly {
    id: string; title: string; label: string; descriptor: string;
  }[];
};

export async function readPublishedExerciseRubric(call: Api, documentId: string): Promise<PublishedRead> {
  try {
    const result = await call("student.exercise-rubric-publication.get", {
      params: { documentId }, query: undefined, body: undefined,
    });
    if (!result.ok) return failure(result.status);
    const publication = result.body.publication;
    if (publication === null) return { kind: "empty" };
    if (!publication || !Array.isArray(publication.selectedLevels) || publication.selectedLevels.length > 12
      || (publication.feedback !== null && typeof publication.feedback !== "string")
      || (publication.selectedLevels.length === 0 && publication.feedback === null)) {
      return { kind: "unavailable" };
    }
    const criteria = definition(publication.rubricVersion, publication.criteria);
    if (criteria === null) return { kind: "unavailable" };
    const seen = new Set<string>();
    const selections = [];
    for (const selection of publication.selectedLevels) {
      if (!selection || seen.has(selection.criterionId) || ![0, 1, 2].includes(selection.level)) return { kind: "unavailable" };
      const criterion = criteria.find(({ id }) => id === selection.criterionId);
      const level = criterion?.levels[selection.level];
      if (!criterion || !level) return { kind: "unavailable" };
      seen.add(criterion.id);
      selections.push({ id: criterion.id, title: criterion.title, label: level.label, descriptor: level.descriptor });
    }
    return { kind: "ready", feedback: publication.feedback, selections };
  } catch {
    return { kind: "unavailable" };
  }
}
