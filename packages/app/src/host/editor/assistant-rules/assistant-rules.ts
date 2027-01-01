// ED-09 (NF2-P9): the rules of the assignment for the Asistent card and the assignment's
// instructions for "Prvi redak", from one read of `student.notice.get` per assignment.
import { useEffect, useState } from "react";

import { readStudentNotice, type StudentNoticeRead } from "../../../../../../src/client/student-notice.ts";
import { AI_PURPOSES, type AiPurpose } from "../../../../../../src/components/teacher/assignment-create.ts";
import { countWords, readingMinutes } from "../ogl-alati/word-count";
import { assistantRulesHr as t } from "./messages.hr";

export type RulesView =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "rules"; policy: string; example: string | null; purposes: readonly { key: AiPurpose; label: string; allowed: boolean; why?: string }[] | null };

type Policy = keyof typeof t.policy;
const isPolicy = (value: string): value is Policy => Object.hasOwn(t.policy, value);

/** The card's content: the policy line and, unless tools are prohibited, every purpose with ✓ or ×. */
export function rulesViewOf(read: StudentNoticeRead | null): RulesView {
  if (read === null) return { kind: "loading" };
  if (read.kind !== "available" || !isPolicy(read.view.aiPolicy)) return { kind: "unavailable" };
  const policy = read.view.aiPolicy;
  if (policy === "prohibited") return { kind: "rules", policy: t.policy.prohibited, example: t.examples.prohibited, purposes: null };
  const allowed = new Set(read.view.aiPurposes);
  // EF-204: only illustrate a purpose explicitly allowed in the published notice.
  const purpose = AI_PURPOSES.find(key => allowed.has(key));
  const reasons = read.view.aiPurposeReasons ?? {};
  return {
    kind: "rules",
    policy: t.policy[policy],
    example: purpose ? t.examples[policy](t.exampleUses[purpose]) : null,
    // ED-D-SVRHE: the teacher's reason only beside a purpose that is not allowed (prototype AX.why).
    purposes: AI_PURPOSES.map((key) => {
      const why = allowed.has(key) ? undefined : reasons[key];
      return { key, label: t.purposes[key], allowed: allowed.has(key), ...(why ? { why } : {}) };
    }),
  };
}

/** The instructions "Prvi redak" shows; null while loading or when the notice cannot be read. */
export function instructionsOf(read: StudentNoticeRead | null): string | null {
  if (read?.kind !== "available") return null;
  const text = read.view.instructions.trim();
  return text === "" ? null : text;
}

/** Only the published instructions count. Use the same estimate as the editor's word count. */
export function instructionTime(text: string | null): string | null {
  const words = text ? countWords(text) : 0;
  return words ? t.instructionTime(readingMinutes(words)) : null;
}

/** Words an hour, drafting with revision: [slower, faster] by assignment type. A guess for planning only. */
const PACE: Readonly<Record<string, readonly [number, number]>> = {
  short_paper: [250, 500], essay: [250, 500], seminar_paper: [200, 450],
  bachelor_thesis: [150, 350], master_thesis: [150, 350], specialist_thesis: [150, 350], doctoral_thesis: [100, 300],
};

/** OC-302: a range of writing hours from the published scope and type; null without either. Nothing about the student. */
export function writingHours(read: StudentNoticeRead | null): { from: number; to: number } | null {
  if (read?.kind !== "available") return null;
  const { workType, wordMin, wordMax } = read.view;
  const pace = Object.hasOwn(PACE, workType) ? PACE[workType] : undefined;
  const least = wordMin ?? wordMax, most = wordMax ?? wordMin;
  if (!pace || !least || !most) return null;
  return { from: Math.max(1, Math.floor(least / pace[1])), to: Math.max(1, Math.ceil(most / pace[0])) };
}

export const noticePath = (assignmentId: string) => `/student/zadatak/${encodeURIComponent(assignmentId)}`;
export const declarationPath = (assignmentId: string) => `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja/izjava`;
/** The work itself: where a sign-in from the declaration's dialog comes back to. */
export const workPath = (assignmentId: string) => `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;

type Reader = (assignmentId: string) => Promise<StudentNoticeRead>;
const cache = new Map<string, Promise<StudentNoticeRead>>();

/** One read per assignment, shared by the card and "Prvi redak"; a failed read is asked again next time. */
export function noticeOnce(assignmentId: string, read: Reader = readStudentNotice): Promise<StudentNoticeRead> {
  const known = cache.get(assignmentId);
  if (known) return known;
  const pending = read(assignmentId).then((result) => {
    if (result.kind !== "available") cache.delete(assignmentId);
    return result;
  });
  cache.set(assignmentId, pending);
  return pending;
}

/** Test seam: forget every read. */
export function forgetNotices(): void {
  cache.clear();
}

export function useAssignmentNotice(assignmentId: string): StudentNoticeRead | null {
  const [read, setRead] = useState<StudentNoticeRead | null>(null);
  useEffect(() => {
    let live = true;
    setRead(null);
    void noticeOnce(assignmentId).then((result) => { if (live) setRead(result); });
    return () => { live = false; };
  }, [assignmentId]);
  // Do not show the previous assignment’s policy while the new notice loads.
  return read?.kind === "available" && read.view.assignmentId !== assignmentId.toLowerCase() ? null : read;
}
