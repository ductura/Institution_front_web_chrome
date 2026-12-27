// OPORAVAK-SLANJA: step 4 has no open editor and never sends text itself, so "Zadrži moj tekst i predaj ga" opens the
// work, where the same submission dialog opens once. Kept in memory only, like newer-choice.ts.
let asked: string | null = null;

export function askSubmitInWork(assignmentId: string): void {
  asked = assignmentId;
}

/** Whether step 4 asked for the dialog in this work; true once. */
export function takeSubmitAsk(assignmentId: string): boolean {
  const mine = asked === assignmentId;
  asked = null;
  return mine;
}
