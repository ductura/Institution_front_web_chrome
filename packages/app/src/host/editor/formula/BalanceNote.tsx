import { balanceOf } from "./balance.ts";
import type { FormulaDialogText } from "./messages.hr.ts";

/** TEH-62: what the two sides of a chemical equation hold, as a help; silent for anything it cannot read. */
export function BalanceNote({ tex, t, className }: { tex: string; t: FormulaDialogText; className?: string | undefined }) {
  const differences = balanceOf(tex);
  if (differences === null) return null;
  return (
    <p className={className} role="status" data-formula-balance="">
      {differences.length === 0 ? t.balanced : t.unbalanced(differences.map((d) => t.difference(d.what, d.left, d.right)))}
    </p>
  );
}
