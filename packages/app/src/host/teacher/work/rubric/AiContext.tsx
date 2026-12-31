"use client";

import { useEffect, useState } from "react";

import type { TeacherDeclarationRead } from "../../../../../../../src/client/declaration.ts";
import { createTeacherDeclarationPort } from "../../ai-declaration/ports";
import { aiContextHr as t } from "./ai-context.messages.hr";
import type { Call } from "./port";

type Policy = keyof typeof t.policy;

/** The course that holds the work's assignment names its AI rule; a route that fails names none. */
async function readPolicy(call: Call, documentId: string): Promise<Policy | null> {
  try {
    const none = { query: undefined, body: undefined };
    const work = await call("teacher.work.get", { params: { documentId }, ...none });
    if (!work.ok) return null;
    const list = await call("teacher.courses.get", { params: undefined, ...none });
    if (!list.ok) return null;
    return list.body.courses.find((c) => c.assignments.some((a) => a.id === work.body.assignmentId))?.aiPolicy ?? null;
  } catch {
    return null;
  }
}

function statement(read: TeacherDeclarationRead | null): string {
  if (read === null) return t.unknown;
  if (read.kind === "no_use") return t.notUsed;
  if (read.kind === "pending") return t.none;
  if (read.kind === "withheld" && !read.used) return t.notUsed;
  if (read.kind !== "ready" && read.kind !== "withheld") return t.unknown;
  return read.uses.length === 0 ? t.used : t.usedFor(read.uses.map((u) => u.purpose).join(", "));
}

/** OC-53: beside the criteria, the course's AI rule and the student's statement. No points and no verdict. */
export function AiContext({ documentId, call }: { documentId: string; call: Call }) {
  const [shown, setShown] = useState<{ policy: Policy | null; read: TeacherDeclarationRead | null } | null>(null);

  useEffect(() => {
    let active = true;
    const read = createTeacherDeclarationPort(call).readTeacher(documentId).catch(() => null);
    void Promise.all([readPolicy(call, documentId), read]).then(([policy, answer]) => {
      if (active) setShown({ policy, read: answer });
    });
    return () => { active = false; };
  }, [call, documentId]);

  if (shown === null) return null;
  return (
    <section aria-label={t.heading}>
      <h3>{t.heading}</h3>
      <p>{`${t.policyLabel}: ${shown.policy === null ? t.policyUnknown : t.policy[shown.policy]}`}</p>
      <p>{`${t.statementLabel}: ${statement(shown.read)}`}</p>
    </section>
  );
}
