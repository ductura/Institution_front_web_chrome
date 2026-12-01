import { cleanLine, MAX_NOTE_LENGTH, MAX_QUESTION_LENGTH, planBody, planFromServer, planOverflow, samePlan, termId, type DraftPlan, type PlanTerm } from "./draft-model";
import type { PlanApi, PlanRead, PlanSnapshot, PlanVersions, PlanWrite } from "./plan-api";
import { draftHr as text } from "./messages.hr";

export type PlanConflict = {
  readonly id: string;
  readonly field: "question" | "purpose" | "term";
  readonly key: string;
  readonly mine: string | null;
  readonly saved: string | null;
};
export type PlanChoices = ReadonlyMap<string, "mine" | "saved">;

const sameTerm = (a: PlanTerm | undefined, b: PlanTerm | undefined) =>
  a?.term === b?.term && a?.definition === b?.definition && a?.kind === b?.kind;

/** Each field is merged independently. A change and a deletion of the same field require a choice. */
export function mergeVersionedPlan(base: DraftPlan, local: DraftPlan, server: DraftPlan, choices?: PlanChoices) {
  const conflicts: PlanConflict[] = [];
  function choose<T>(field: PlanConflict["field"], key: string, before: T, mine: T, saved: T,
    equal: (a: T, b: T) => boolean, display: (value: T) => string | null): T {
    if (equal(mine, before)) return saved;
    if (equal(saved, before) || equal(mine, saved)) return mine;
    const id = `${field}:${key}`;
    const choice = choices?.get(id);
    if (choice === "saved") return saved;
    if (choice === undefined) conflicts.push({ id, field, key, mine: display(mine), saved: display(saved) });
    return mine;
  }

  const question = choose("question", "", base.question, local.question, server.question,
    (a, b) => cleanLine(a ?? "", MAX_QUESTION_LENGTH) === cleanLine(b ?? "", MAX_QUESTION_LENGTH), (value) => value);
  const purposes: Record<string, string> = {};
  for (const key of new Set([...Object.keys(server.purposes), ...Object.keys(local.purposes), ...Object.keys(base.purposes)])) {
    const purpose = choose("purpose", key, base.purposes[key], local.purposes[key], server.purposes[key],
      (a, b) => cleanLine(a ?? "", MAX_NOTE_LENGTH) === cleanLine(b ?? "", MAX_NOTE_LENGTH), (value) => value ?? null);
    if (purpose !== undefined) purposes[key] = purpose;
  }

  const termsOf = (plan: DraftPlan) => new Map(plan.terms.map((term) => [termId(term), term]));
  const before = termsOf(base), mine = termsOf(local), saved = termsOf(server);
  const terms: PlanTerm[] = [];
  for (const key of new Set([...saved.keys(), ...mine.keys(), ...before.keys()])) {
    const term = choose("term", key, before.get(key), mine.get(key), saved.get(key), sameTerm,
      (value) => value === undefined ? null : `${value.term} (${value.kind === "term" ? text.kindTerm : text.kindAbbreviation}): ${value.definition}`);
    if (term !== undefined) terms.push(term);
  }
  return { plan: { question, purposes, terms }, conflicts };
}

export type PlanIntent = {
  readonly plan: DraftPlan;
  readonly base: DraftPlan;
  readonly versions?: PlanVersions;
  readonly legacy?: true;
  /** The submitted view behind unconfirmed typing when the server also merged another device's changes. */
  readonly comparisonBase?: DraftPlan;
};
export type PlanReview = {
  readonly kind: "review";
  readonly reason: "fields" | "cleared" | "unversioned";
  readonly current: PlanSnapshot;
  readonly conflicts: readonly PlanConflict[];
};
type PlanSave = PlanReview
  | { readonly kind: "saved"; readonly current: PlanSnapshot }
  | { readonly kind: "over"; readonly current: PlanSnapshot; readonly plan: DraftPlan; readonly list: "purposes" | "terms" }
  | { readonly kind: "unavailable" | "signedOut" | "stopped" };

export const isPristine = (v: PlanVersions): boolean => v.stateVersion === "0" && v.lastClearedVersion === "0";
const newer = (a: string, b: string): boolean => BigInt(a) > BigInt(b);

/** A clear is a fence even when a later writer has already created a new plan. */
export const clearedAfter = (intent: PlanIntent, current: PlanSnapshot): boolean =>
  intent.versions !== undefined && newer(current.lastClearedVersion, intent.versions.stateVersion);

export function reviewOf(intent: PlanIntent, current: PlanSnapshot): PlanReview | null {
  if (intent.versions === undefined) return { kind: "review", reason: "unversioned", current, conflicts: [] };
  if (clearedAfter(intent, current)) {
    return { kind: "review", reason: "cleared", current, conflicts: [] };
  }
  if (intent.legacy && !isPristine(current)) return { kind: "review", reason: "unversioned", current, conflicts: [] };
  const { conflicts } = mergeVersionedPlan(intent.comparisonBase ?? intent.base, intent.plan, current.plan);
  return conflicts.length === 0 ? null : { kind: "review", reason: "fields", current, conflicts };
}

/** Queued callers keep their Web Lock across this read / compare / conditional write sequence. */
export async function savePlan(planTransport: PlanApi, documentId: string, intent: PlanIntent, liveKeys: readonly string[], signal: AbortSignal,
  alive: () => boolean): Promise<PlanSave> {
  const read = () => planTransport.read(documentId, signal).catch((): PlanRead => ({ kind: "unavailable" }));
  let current = await read();
  if (!alive()) return { kind: "stopped" };
  let attempted: DraftPlan | null = null;
  // The initial write plus at most one retry. One last read may confirm an uncertain retry, without writing again.
  for (let writes = 0; writes <= 2; writes += 1) {
    if (current.kind !== "ready") return { kind: current.kind };
    if (intent.versions && newer(intent.versions.stateVersion, current.stateVersion)) return { kind: "unavailable" };
    if (clearedAfter(intent, current)) return { kind: "review", reason: "cleared", current, conflicts: [] };
    if (attempted !== null && samePlan(attempted, current.plan)) return { kind: "saved", current };
    const review = reviewOf(intent, current);
    if (review !== null) return review;
    const merged = mergeVersionedPlan(intent.comparisonBase ?? intent.base, intent.plan, current.plan).plan;
    const overflow = planOverflow(merged);
    if (overflow !== null) return { kind: "over", current, plan: merged, list: overflow };
    if (samePlan(merged, current.plan)) return { kind: "saved", current };
    if (writes === 2) return { kind: "unavailable" };
    attempted = planFromServer(planBody(merged, liveKeys));
    if (!alive()) return { kind: "stopped" };
    const result = await planTransport.write(documentId, merged, current.stateVersion, liveKeys, signal)
      .catch((): PlanWrite => ({ kind: "uncertain" }));
    if (!alive()) return { kind: "stopped" };
    if (result.kind === "saved") return { kind: "saved", current: result };
    if (result.kind === "signedOut" || result.kind === "unavailable") return { kind: result.kind };
    current = await read();
    if (!alive()) return { kind: "stopped" };
  }
  return { kind: "unavailable" };
}
