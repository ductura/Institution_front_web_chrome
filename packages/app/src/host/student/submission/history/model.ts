// NF-3 PR-15 (E-11c): the rows of "Moje predaje", newest first. A plain module, tested without rendering.
import type { SignedWithdrawalReceipt } from "../withdraw/contract";
import { atOf } from "../steps/time";
import type { HistoryEvent } from "./contract";
import { historyText } from "./messages.hr";
import type { AfterWords } from "./words";

export type HistoryRow = {
  readonly key: string;
  readonly submissionId: string;
  readonly attempt: number;
  readonly revision: number;
  /** "Predaja 2, 20. 12. 2026. u 23:05" (+ ", nakon roka"). */
  readonly line: string;
  /** The reader's own confirmation of a team's submission; the server names no other member. */
  readonly team?: string;
  readonly state:
    | { readonly kind: "current" }
    | { readonly kind: "earlier" }
    | { readonly kind: "withdrawn"; readonly line: string; readonly receipt: SignedWithdrawalReceipt | null };
};

// Equal server timestamps must not make a prior attempt current or move its withdrawal before it.
const byTime = (a: HistoryEvent, b: HistoryEvent) =>
  (a.at < b.at ? -1 : a.at > b.at ? 1 : 0) || a.attempt - b.attempt ||
  Number(a.kind === "withdrawal") - Number(b.kind === "withdrawal");

/**
 * One row per submission. A submission with a withdrawal of the same id is withdrawn; the newest
 * submission can be withdrawn without reinstating a previous one. Nothing is guessed:
 * the rows are the server's events only.
 */
export function historyRows(events: readonly HistoryEvent[], words: Pick<AfterWords, "history" | "at"> = { history: historyText, at: atOf }): readonly HistoryRow[] {
  const { history: t, at } = words;
  const sorted = [...events].sort(byTime);
  const withdrawals = new Map<string, Extract<HistoryEvent, { kind: "withdrawal" }>>();
  for (const e of sorted) if (e.kind === "withdrawal") withdrawals.set(e.submissionId, e);
  const submissions = sorted.filter((e): e is Extract<HistoryEvent, { kind: "submission" }> => e.kind === "submission");
  const latest = submissions.at(-1);
  return submissions.reverse().map((s) => {
    const withdrawal = withdrawals.get(s.submissionId);
    const line = t.attempt.replace("{n}", String(s.attempt)).replace("{at}", at(s.at)) + (s.afterDeadline ? t.afterDeadline : "");
    const state: HistoryRow["state"] = withdrawal !== undefined
      ? { kind: "withdrawn", line: t.withdrawn.replace("{at}", at(withdrawal.at)), receipt: withdrawal.receipt }
      : s === latest ? { kind: "current" } : { kind: "earlier" };
    return { key: s.id, submissionId: s.submissionId, attempt: s.attempt, revision: s.revision, line, state,
      ...(s.teamConfirmedAt === undefined ? {} : { team: t.teamConfirmed.replace("{at}", atOf(s.teamConfirmedAt)) }) };
  });
}

/** Whether the newest event is a withdrawal: the work is open again (E-11e after a reload). */
export function lastIsWithdrawal(events: readonly HistoryEvent[]): boolean {
  const sorted = [...events].sort(byTime);
  return sorted.at(-1)?.kind === "withdrawal";
}
