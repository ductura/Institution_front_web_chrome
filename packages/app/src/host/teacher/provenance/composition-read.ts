// NF-NAS-6B: the teacher's read of work.origin-composition-second.get with the counts of API 1.252.0 (NF-NAS-6-SRV).
// Since then every part carries `characters` and `changes` and the answer a `basis` of all recorded inputs in the
// work; the percent is round(100 * characters / basis.characters, 1). The student's reader keeps only the percent;
// this one keeps the counts, so the teacher's screens can say „18 % svih zabilježenih unosa u radu, 1 240 od 6 900
// znakova”. Nothing is added up here: the basis is the server's own. An answer whose numbers contradict each other is
// not shown (unavailable), so a percent never stands beside counts that do not give it.
import { createApi, type ApiOptions } from "@/client/api";

import { readOfParts } from "../../student/work/origin/model";
import { ORIGIN_KINDS, type OriginComposition, type OriginKind, type OriginRead } from "./origin";

export type CountedPart = { readonly kind: string; readonly percent: number; readonly characters?: number; readonly changes?: number };
export type CompositionAnswer = { readonly parts: readonly CountedPart[]; readonly basis?: { readonly characters: number; readonly changes: number } };

const OPERATION = "work.origin-composition-second.get";

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** The percent the counts give; the server rounds to one decimal and sends 0 while the basis is 0. */
export const percentOf = (characters: number, basis: number): number => (basis === 0 ? 0 : tenth((100 * characters) / basis));

function agrees(part: CountedPart, basis: { characters: number; changes: number }): boolean {
  const { characters, changes } = part;
  if (characters === undefined || changes === undefined) return false;
  if (characters > basis.characters || changes > basis.changes) return false;
  // Characters without a change, or a change without characters, is not a recorded input.
  if ((characters === 0) !== (changes === 0)) return false;
  return Math.abs(part.percent - percentOf(characters, basis.characters)) < 0.05 + 1e-9;
}

/**
 * The composition of one answer. Without any count (a server before API 1.252.0) it is the student's composition:
 * percents only, no basis. With counts every part must carry both, each kind once, and every percent must follow
 * from its counts and the basis; otherwise the answer is unavailable.
 */
export function compositionOfAnswer(answer: CompositionAnswer): OriginRead {
  const { parts, basis } = answer;
  const counted = basis !== undefined || parts.some((p) => p.characters !== undefined || p.changes !== undefined);
  if (!counted) return readOfParts(parts);
  if (basis === undefined) return { kind: "unavailable" };
  const kinds = parts.map((p) => p.kind);
  if (new Set(kinds).size !== kinds.length || !kinds.every((k) => (ORIGIN_KINDS as readonly string[]).includes(k))) return { kind: "unavailable" };
  if (!parts.every((p) => agrees(p, basis))) return { kind: "unavailable" };
  if (basis.characters === 0) return { kind: "empty" };
  const shares = ORIGIN_KINDS.map((kind: OriginKind) => {
    const part = parts.find((p) => p.kind === kind);
    return { kind, codePoints: part?.characters ?? 0, percent: part?.percent ?? 0 };
  });
  const composition: OriginComposition = {
    totalCodePoints: basis.characters, basis: { characters: basis.characters, changes: basis.changes }, shares, segments: [], rhythmRecorded: false,
  };
  return { kind: "ready", composition };
}

export type TeacherCompositionCall = (documentId: string) => Promise<OriginRead>;

export function teacherCompositionReader(options?: ApiOptions): TeacherCompositionCall {
  return async (documentId) => {
    if (documentId.length === 0) return { kind: "notFound" };
    try {
      const answer = await createApi(options)(OPERATION, { params: { documentId }, query: undefined, body: undefined });
      if (answer.ok) return answer.status === 200 ? compositionOfAnswer(answer.body) : { kind: "unavailable" };
      if (answer.status === 401) return { kind: "signedOut" };
      if (answer.status === 404) return { kind: "notFound" };
    } catch {
      return { kind: "unavailable" };
    }
    return { kind: "unavailable" };
  };
}

export const readTeacherComposition: TeacherCompositionCall = (documentId) => teacherCompositionReader()(documentId);
