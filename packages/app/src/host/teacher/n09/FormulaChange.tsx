import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { compareMessages as m } from "./compare.messages.hr";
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
    const positions: [string, number, number][] = [];
    parts.forEach((part, index) => {
      if (!("children" in part)) return;
      const start = tex.length;
      for (const child of part.children) if (child.type === "inlineFormula") tex.push(child.tex);
      if (block.type === "box" && tex.length !== start) positions.push([part.id, index, tex.length - start]);
    });
    // Equal flattened lists can describe different paragraphs of the same box.
    const key = positions.length ? JSON.stringify([block.id, positions]) : block.id;
    if (tex.length) values.set(key, { id: block.id, inline: true, tex });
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
    {change.before.some(row => row.inline) && change.after.some(row => row.inline) &&
      <p>{m.formulaOrder}</p>}
    <dl>
      <dt>Prije promjene</dt><dd>{show(change.before)}</dd>
      <dt>Poslije promjene</dt><dd>{show(change.after)}</dd>
    </dl>
  </details>;
}
