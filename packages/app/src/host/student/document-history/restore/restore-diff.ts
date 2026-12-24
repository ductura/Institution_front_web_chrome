// ED-17 (NF2-P15): how much a restore changes, said beside the change itself.
import type { DiffPart } from "@ductura/ui";

/** Paragraphs added and removed; one that changed counts on each side it changed, and a side with none is left out. */
export function changedParagraphs(blocks: readonly { readonly parts: readonly DiffPart[] }[]): { readonly added?: string; readonly removed?: string } {
  const count = (kind: DiffPart["kind"]) => blocks.filter(({ parts }) => parts.some((part) => part.kind === kind)).length;
  const added = count("added"), removed = count("removed");
  return { ...(added > 0 ? { added: paragraphs(added) } : {}), ...(removed > 0 ? { removed: paragraphs(removed) } : {}) };
}

/** Croatian plural of "odlomak": 1 odlomak, 2–4 odlomka, otherwise odlomaka (11–14 too). */
export function paragraphs(n: number): string {
  const ten = n % 10, hundred = n % 100;
  if (ten === 1 && hundred !== 11) return `${n} odlomak`;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return `${n} odlomka`;
  return `${n} odlomaka`;
}
