// IDE-F3-WEB-PREDAJA-BLOK: the server's warnings of the submission just accepted, handed from the sending step to its
// receipt. Kept in memory only, for one submission; the receipt is read from the server and does not depend on it.
import type { SubmitOutcome, WordWarning } from "../../../../../../../src/client/submission";

let kept: { readonly submissionId: string; readonly warnings: readonly WordWarning[] } | null = null;

/** Keeps what the server said of this accepted submission; without warnings nothing of an earlier one stays. */
export function rememberWarnings({ receipt, warnings }: Extract<SubmitOutcome, { kind: "predano" }>): void {
  kept = warnings === undefined ? null : { submissionId: receipt.payload.submissionId, warnings };
}

/** The warnings of exactly this submission; undefined for any other. */
export function warningsOf(submissionId: string): readonly WordWarning[] | undefined {
  return kept?.submissionId === submissionId ? kept.warnings : undefined;
}
