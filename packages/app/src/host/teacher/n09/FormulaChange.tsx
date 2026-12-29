import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import styles from "./Panel.module.css";

type Values = { id: string; inline: boolean; tex: string[] };
export type FormulaChange = { before: Values[]; after: Values[] };

// Describe the two verified snapshots. A position in a paragraph is not a
// persistent formula identity, especially after inserting a second formula.
function formulas(nodes: readonly DocumentNodeV3[]) {
  const values = new Map<string, Values>();
  for (const node of nodes) {
    const block = replayRichBlock(node);
    if (!block) continue;
    if (block.type === "formula") {
      values.set(block.id, { id: block.id, inline: false, tex: [block.tex] });
      continue;
    }
    const parts = block.type === "box" ? block.children : [block];
    const tex: string[] = [];
    for (const part of parts) {
      if (!("children" in part)) continue;
      for (const child of part.children) if (child.type === "inlineFormula") tex.push(child.tex);
    }
    if (tex.length) values.set(block.id, { id: block.id, inline: true, tex });
  }
  return values;
}

export function formulaChange(before: readonly DocumentNodeV3[] | null, after: readonly DocumentNodeV3[] | null): FormulaChange | null {
  if (!before || !after || before === after) return null;
  const a = formulas(before), b = formulas(after);
  for (const [id, first] of a) {
    const last = b.get(id);
    if (last && last.inline === first.inline && first.tex.length === last.tex.length &&
        first.tex.every((tex, i) => tex === last.tex[i])) {
      a.delete(id);
      b.delete(id);
    }
  }
  return a.size || b.size ? { before: [...a.values()], after: [...b.values()] } : null;
}

export function FormulaDetails({ change }: { change: FormulaChange }) {
  const show = (rows: Values[]) => rows.length === 0 ? "Nema formule." :
    rows.map(row => <div key={row.id}>
      <span>{row.inline ? "U retku" : "Zasebna formula"}</span>
      {row.tex.map((tex, i) => <code key={i}>{tex}</code>)}
    </div>);
  return <details className={styles.formulaChange}>
    <summary>Formule u promijenjenim dijelovima (LaTeX)</summary>
    <dl>
      <dt>Prije promjene</dt><dd>{show(change.before)}</dd>
      <dt>Poslije promjene</dt><dd>{show(change.after)}</dd>
    </dl>
  </details>;
}
