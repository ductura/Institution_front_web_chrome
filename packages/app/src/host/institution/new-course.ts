/**
 * FUN-KOPIJA-WEB-ADMIN (kolegij-nova-godina-admin): the administrator's "Novi kolegij" and "Kolegij za sljedeću godinu".
 * The rules of the form on the limits of institution.admin-courses.post, and the one call that creates the course.
 * One attempt per call and never a retry: an answer that does not prove the outcome is "unconfirmed".
 */

import { createApi, type ApiOptions } from "@/client/api";
import { zagrebWall } from "@/lib/i18n/zagreb";

import { settleWrite } from "../shared/actions/write-outcome";
import { invalidInput, type InstitutionCourse } from "./reads";

export const AI_POLICIES = ["prohibited", "partially_allowed", "encouraged"] as const;
export type AiPolicy = (typeof AI_POLICIES)[number];

export const NAME_MAX = 160;
export const GROUP_MAX = 80;
export const GROUPS_MAX = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YEAR = /^([0-9]{4})\/([0-9]{4})$/;

/** What the administrator types or picks. Groups are one name per line. */
export type NewCourseFields = {
  readonly name: string;
  readonly academicYear: string;
  readonly aiPolicy: string;
  readonly holderId: string;
  readonly groups: string;
};

export type NewCourseInput = {
  name: string;
  academicYear: string;
  aiPolicy: AiPolicy;
  holderId: string;
  groups: string[];
};

export type FieldError =
  | "nameRequired" | "nameTooLong" | "yearInvalid" | "policyInvalid" | "holderRequired"
  | "groupsTooMany" | "groupTooLong" | "groupDuplicate";
export type FieldName = "name" | "academicYear" | "aiPolicy" | "holderId" | "groups";
export type FieldErrors = Partial<Record<FieldName, FieldError>>;

/** Length in code points, as the contract's maxLength counts. */
const length = (value: string): number => [...value].length;

/** "2026/2027" → "2027/2028"; null for anything that is not two consecutive years. */
export function nextYear(year: string): string | null {
  const match = YEAR.exec(year);
  if (match === null) return null;
  const from = Number(match[1]);
  return Number(match[2]) === from + 1 ? `${from + 1}/${from + 2}` : null;
}

/** The academic year running on `now` (from 1 October in Zagreb, not on the device) and the next one. */
export function academicYears(now: Date): [string, string] {
  const { year, month } = zagrebWall(now.getTime());
  const start = month >= 10 ? year : year - 1;
  return [`${start}/${start + 1}`, `${start + 1}/${start + 2}`];
}

/** The years the form offers: the institution's own, the running and the next one, and the asked one; newest first, once each. */
export function formYears(known: readonly string[], now: Date, extra: readonly string[] = []): string[] {
  return [...new Set([...known, ...academicYears(now), ...extra].filter((y) => YEAR.test(y)))].sort().reverse();
}

/** The form, checked: the body for the contract or the errors to show next to the fields. */
export function checkNewCourse(fields: NewCourseFields): { ok: true; input: NewCourseInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = fields.name.trim();
  if (name === "") errors.name = "nameRequired";
  else if (length(name) > NAME_MAX) errors.name = "nameTooLong";
  if (nextYear(fields.academicYear) === null) errors.academicYear = "yearInvalid";
  const aiPolicy = AI_POLICIES.find((policy) => policy === fields.aiPolicy);
  if (aiPolicy === undefined) errors.aiPolicy = "policyInvalid";
  const holderId = fields.holderId.trim();
  if (!UUID.test(holderId)) errors.holderId = "holderRequired";
  const groups = fields.groups.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");
  if (groups.length > GROUPS_MAX) errors.groups = "groupsTooMany";
  else if (groups.some((group) => length(group) > GROUP_MAX)) errors.groups = "groupTooLong";
  else if (new Set(groups.map((group) => group.toLocaleLowerCase("hr"))).size !== groups.length) errors.groups = "groupDuplicate";
  if (Object.keys(errors).length > 0 || aiPolicy === undefined) return { ok: false, errors };
  return { ok: true, input: { name, academicYear: fields.academicYear, aiPolicy, holderId, groups } };
}

/** The form for the next year of a course: its name, holder and group names, one year on. The AI rule is not in the list, so it stays the default. */
export function nextYearFields(course: InstitutionCourse, year: string): NewCourseFields | null {
  const next = nextYear(year);
  if (next === null) return null;
  return {
    name: course.name,
    academicYear: next,
    aiPolicy: AI_POLICIES[0],
    holderId: course.holder?.personId ?? "",
    groups: course.groups.map((group) => group.name).join("\n"),
  };
}

export type CreateOutcome =
  | { kind: "created"; academicYear: string; name: string }
  | { kind: "invalid"; errors?: FieldErrors } // checked here without a request (with the fields), or 400, 413, 415, 422 (the contract names no field)
  | { kind: "unauthorized" } // 401
  | { kind: "forbidden" } // 403
  | { kind: "conflict" } // 409: the same name in that year with other content
  | { kind: "unconfirmed" }; // anything else, also a 200 that does not name the course: it may exist

export async function createCourse(fields: NewCourseFields, options: ApiOptions = {}): Promise<CreateOutcome> {
  const checked = checkNewCourse(fields);
  if (!checked.ok) return { kind: "invalid", errors: checked.errors };
  const { input } = checked;
  const outcome = await settleWrite(
    () => createApi(options)("institution.admin-courses.post", { params: undefined, query: undefined, body: input }),
    { expected: ({ body }) => UUID.test(body.id) },
  );
  if (outcome.kind === "done") return { kind: "created", academicYear: input.academicYear, name: input.name };
  if (outcome.kind === "unconfirmed") return outcome;
  if (outcome.status === 401) return { kind: "unauthorized" };
  if (outcome.status === 403) return { kind: "forbidden" };
  if (outcome.status === 409) return { kind: "conflict" };
  return { kind: invalidInput(outcome.status) ? "invalid" : "unconfirmed" };
}
