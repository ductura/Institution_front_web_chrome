// NAST-4: pure rules of the post-submission revision plan (package "Predani rad": plan, proofs, versions).
// No network call here; the port in port.ts is the only door to data.

export type ProofStatus = "pending" | "accepted" | "returned";
/** One student answer to a plan item: a changed passage ("edit", makes a new version) or "Zadrži tekst" ("keep"). */
export type Proof = {
  readonly id: string; readonly itemId: string; readonly kind: "edit" | "keep";
  readonly fromVersion: number; readonly toVersion: number;
  readonly why: string; readonly day: string; readonly status: ProofStatus;
  readonly reason: string | null;
};
export type PlanItem = {
  readonly id: string; readonly task: string; readonly chapter: string | null;
  /** "Uvrsti u plan dorade": the teacher put the comment into the plan. */
  readonly inPlan: boolean;
};
export type DoradaData = {
  readonly items: readonly PlanItem[]; readonly proofs: readonly Proof[];
  /** How many versions the work has (V1 is the submitted one). */
  readonly versions: number;
  /** The confirmed plan's deadline (`YYYY-MM-DD`), null while the plan is not confirmed. */
  readonly confirmedDue: string | null;
};

export type ItemState = "open" | "waiting" | "accepted" | "returned";

/** The newest proof of an item decides its state. */
export function itemState(item: PlanItem, proofs: readonly Proof[]): ItemState {
  const last = [...proofs].reverse().find((p) => p.itemId === item.id);
  if (last === undefined) return "open";
  return last.status === "pending" ? "waiting" : last.status;
}

export const stateLabel: Readonly<Record<ItemState, string>> = {
  open: "Otvoreno", waiting: "Čeka pregled", accepted: "Prihvaćeno", returned: "Vraćeno na doradu",
};

/** The plan: items the teacher put in, newest answers last. Accepted items leave the open count. */
export function planItems(data: DoradaData): readonly PlanItem[] { return data.items.filter((i) => i.inPlan); }
export function openCount(data: DoradaData): number {
  return planItems(data).filter((i) => itemState(i, data.proofs) !== "accepted").length;
}

/** Plan can be confirmed once it has an item that is not accepted and a deadline that is not in the past. */
export type ConfirmError = "emptyPlan" | "dueRequired" | "pastDue";
export function confirmPlan(data: DoradaData, due: string, today: string): { ok: true; due: string } | { ok: false; error: ConfirmError } {
  if (openCount(data) === 0) return { ok: false, error: "emptyPlan" };
  if (due === "") return { ok: false, error: "dueRequired" };
  return due < today ? { ok: false, error: "pastDue" } : { ok: true, due };
}

/** V1..V4 chips: the last four versions, so a long history stays one row. */
export function versionChips(count: number, current: number): readonly { readonly version: number; readonly label: string; readonly current: boolean }[] {
  const last = Math.max(1, count);
  const first = Math.max(1, last - 3);
  return Array.from({ length: last - first + 1 }, (_, i) => ({ version: first + i, label: `V${first + i}`, current: first + i === current }));
}

/** "V2 na V3" for an edit, "V2" for "Zadrži tekst". */
export function proofVersions(p: Proof): string { return p.kind === "keep" ? `V${p.fromVersion}` : `V${p.fromVersion} na V${p.toVersion}`; }

/** "30. 11. 2026." from `YYYY-MM-DD`. */
export function dayText(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d}. ${m}. ${y}.`;
}

export type ReviewError = "emptyWhy" | "emptyAfter";
/** "Zatraži pregled": a reason is always needed; an edit also needs the changed passage. */
export function buildProof(input: { kind: "edit" | "keep"; why: string; after: string; before: string }): { ok: true; why: string } | { ok: false; error: ReviewError } {
  const why = input.why.normalize("NFC").trim();
  if (why === "") return { ok: false, error: "emptyWhy" };
  if (input.kind === "edit" && (input.after.trim() === "" || input.after.trim() === input.before.trim())) return { ok: false, error: "emptyAfter" };
  return { ok: true, why };
}
