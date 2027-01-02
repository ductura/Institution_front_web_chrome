"use client";

import { useEffect, useState } from "react";

import type { TeacherDeclarationRead } from "../../../../../../../src/client/declaration.ts";
import { createTeacherDeclarationPort } from "../../ai-declaration/ports";
import { aiContextHr as t } from "./ai-context.messages.hr";
import type { Call } from "./port";

type Policy = keyof typeof t.policy;
/** `level` is undefined when the assignment has a rule no level names, so only the rule is shown. */
type Course = { own: boolean; policy: Policy; role: keyof typeof t.role | null; level: string | null | undefined };

/** The assignment's own rule (OC-53). Not in the contract extract yet; src/client lets both through as optional. */
type AssignmentRule = { readonly aiPolicy?: Policy; readonly aiLevelKey?: string | null };

/** The institution's name for the course's AI level; null when the levels cannot be read or do not name the key. */
async function readLevel(call: Call, key: string): Promise<string | null> {
  try {
    const list = await call("institution.ai-levels.get", { params: undefined, query: {}, body: undefined });
    return list.ok ? (list.body.levels.find((level) => level.key === key)?.nameHr ?? null) : null;
  } catch {
    return null;
  }
}

/**
 * The AI rule and level of the work's assignment, or of the course that holds it while the server names none for the
 * assignment, and the caller's role; a route that fails names none.
 */
async function readCourse(call: Call, documentId: string): Promise<Course | null> {
  try {
    const none = { query: undefined, body: undefined };
    const work = await call("teacher.work.get", { params: { documentId }, ...none });
    if (!work.ok) return null;
    const list = await call("teacher.courses.get", { params: undefined, ...none });
    if (!list.ok) return null;
    const course = list.body.courses.find((c) => c.assignments.some((a) => a.id === work.body.assignmentId));
    // teamRole is not in the contract extract yet; src/client lets it through as an optional field.
    if (!course) return null;
    const own = course.assignments.find((a) => a.id === work.body.assignmentId) as AssignmentRule | undefined;
    // A course without a chosen level is at the template level named like its rule.
    const key = own?.aiLevelKey === undefined ? course.aiLevelKey ?? course.aiPolicy : own.aiLevelKey;
    const level = key === null ? undefined : await readLevel(call, key);
    return { own: own?.aiPolicy !== undefined, policy: own?.aiPolicy ?? course.aiPolicy, role: (course as { teamRole?: Course["role"] }).teamRole ?? null, level };
  } catch {
    return null;
  }
}

/** What the declaration states; null when it cannot be read. */
function statement(read: TeacherDeclarationRead | null): string | null {
  if (read === null) return null;
  if (read.kind === "no_use") return t.notUsed;
  if (read.kind === "pending") return t.none;
  if (read.kind === "withheld" && !read.used) return t.notUsed;
  if (read.kind !== "ready" && read.kind !== "withheld") return null;
  return read.uses.length === 0 ? t.used : t.usedFor(read.uses.map((u) => u.purpose).join(", "));
}

/** OC-49: the same words for the digest beside the rubric; null when the declaration cannot be read. */
export const readStatement = (call: Call, documentId: string): Promise<string | null> =>
  createTeacherDeclarationPort(call).readTeacher(documentId).then(statement, () => null);

/** OC-53: beside the criteria, the assignment's AI rule and level and the student's statement. No points and no verdict. */
export function AiContext({ documentId, call }: { documentId: string; call: Call }) {
  const [shown, setShown] = useState<{ course: Course | null; read: TeacherDeclarationRead | null } | null>(null);

  useEffect(() => {
    let active = true;
    const read = createTeacherDeclarationPort(call).readTeacher(documentId).catch(() => null);
    void Promise.all([readCourse(call, documentId), read]).then(([course, answer]) => {
      if (active) setShown({ course, read: answer });
    });
    return () => { active = false; };
  }, [call, documentId]);

  if (shown === null) return null;
  const role = shown.course?.role;
  return (
    <>
    {role ? <p>{`${t.roleLabel}: ${t.role[role]}`}</p> : null}
    <section aria-label={t.heading}>
      <h3>{t.heading}</h3>
      <p>{`${shown.course?.own ? t.assignmentPolicyLabel : t.policyLabel}: ${shown.course === null ? t.policyUnknown : t.policy[shown.course.policy]}`}</p>
      {shown.course !== null && shown.course.level === undefined ? null : <p>{`${shown.course?.own ? t.levelLabel : t.courseLevelLabel}: ${shown.course?.level ?? t.levelUnknown}`}</p>}
      <p>{`${t.statementLabel}: ${statement(shown.read) ?? t.unknown}`}</p>
    </section>
    </>
  );
}
