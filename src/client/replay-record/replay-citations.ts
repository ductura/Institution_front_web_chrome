import type { Node as PmNode } from "@tiptap/pm/model";
import { cellCitationsOf, citedSourcesOf, type CitationLocatorKind, type CitationPurpose, type CitationNodeV5 } from "@/domain/document/schema";

/**
 * Counts by cited source, attributes and slot at one paragraph, not a claim that one
 * particular occurrence was inserted, moved or edited. blockId names the
 * outer block (the box for a nested paragraph). A null id means the step
 * cannot identify that location uniquely. Counts at such locations aggregate
 * indistinguishable occurrences in the affected blocks only.
 */
export type ReplayCitationChange = {
  readonly blockId: string | null;
  readonly paragraphId: string | null;
  readonly sourceId: string;
  readonly locator: string | null;
  readonly via: string | null;
  readonly locatorKind?: CitationLocatorKind;
  readonly prefix?: string;
  readonly purpose?: CitationPurpose;
  readonly suffix?: string;
  readonly suppressAuthor?: true;
  /** One-based position of a secondary source. The leading source keeps
   * its original count even when more sources are added to the citation. */
  readonly position?: number;
  readonly footnote?: true;
  readonly rq: string | null;
  readonly beforeCount: number;
  readonly afterCount: number;
};

type Occurrence = Omit<ReplayCitationChange, "beforeCount" | "afterCount">;

function id(node: PmNode): string | null {
  return typeof node.attrs.nodeId === "string" ? node.attrs.nodeId : null;
}

// During a split, even a non-null id can temporarily name two paragraphs.
// Inspect only block identities, never text or inline children.
function duplicates(doc: PmNode): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  doc.descendants((node) => {
    const key = id(node)?.toLowerCase();
    if (key) {
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
    return node.type.name === "box";
  });
  return repeated;
}

function noteWithCitations(node: PmNode): boolean {
  return node.type.name === "footnote"
    && Array.isArray(node.attrs.content) && node.attrs.content.some(part => part.type === "citation");
}

function occurrences(doc: PmNode, from: number, to: number): Occurrence[] {
  const found: Occurrence[] = [];
  doc.nodesBetween(from, to, (block) => {
    const blockId = id(block);
    const read = (paragraph: PmNode) => {
      const paragraphId = id(paragraph);
      const add = (atom: CitationNodeV5, footnote: boolean) => {
        for (const [i, part] of citedSourcesOf(atom).entries()) {
          found.push({
            blockId, paragraphId, sourceId: part.sourceId, locator: part.locator ?? null,
            via: part.via ?? null, rq: atom.rq ?? null,
            ...(part.locatorKind && { locatorKind: part.locatorKind }),
            ...(part.prefix && { prefix: part.prefix }),
            ...(part.purpose && { purpose: part.purpose }),
            ...(part.suffix && { suffix: part.suffix }),
            ...(part.suppressAuthor && { suppressAuthor: true }),
            ...(i > 0 && { position: i + 1 }), ...(footnote && { footnote: true }),
          });
        }
      };
      // R-79: a table has no inline children; what its cells cite is counted at the table.
      if (paragraph.type.name === "table") for (const own of cellCitationsOf(paragraph.attrs)) add(own, false);
      paragraph.forEach((child) => {
        if (child.type.name === "citation") add(child.attrs as CitationNodeV5, false);
        if (noteWithCitations(child)) {
          for (const part of child.attrs.content) if (part.type === "citation") add(part, true);
        }
      });
    };
    if (block.type.name === "box") block.forEach(read);
    else read(block);
    return false;
  });
  return found;
}

/** Deleting text within one paragraph cannot change counts outside the removed range. */
function removesOnlyText(doc: PmNode, from: number, to: number): boolean {
  if (from === to) return true;
  const start = doc.resolve(from);
  if (!start.parent.isTextblock || !start.sameParent(doc.resolve(to))) return false;
  let citation = false;
  start.parent.nodesBetween(start.parentOffset, start.parentOffset + to - from, (node) => {
    if (node.type.name === "citation" || noteWithCitations(node)) citation = true;
  });
  return !citation;
}

/** Only replacements can affect counts. Plain typing never needs a paragraph scan. */
export function citationChangesOf(before: PmNode, after: PmNode, step: unknown, from: number, to: number, end: number): ReplayCitationChange[] | undefined {
  if (!before.type.schema.nodes.citation) return;
  const { stepType, slice } = step as { stepType: string; slice?: { content?: { type: string }[] } };
  if (stepType !== "replace" && stepType !== "replaceAround") return;
  if (stepType === "replace" && (!slice || slice.content?.every((node) => node.type === "text")) && removesOnlyText(before, from, to)) return;

  const left = occurrences(before, from, to);
  const right = occurrences(after, from, end);
  if (!left.length && !right.length) return;

  const counts = new Map<string, ReplayCitationChange>();
  function count(doc: PmNode, atoms: Occurrence[], field: "beforeCount" | "afterCount") {
    if (!atoms.length) return;
    const repeated = duplicates(doc);
    const unique = (key: string | null) => key && !repeated.has(key.toLowerCase()) ? key : null;
    for (const atom of atoms) {
      const paragraphId = unique(atom.paragraphId);
      const blockId = unique(atom.blockId);
      // Wrapping a paragraph in a box does not change its citations.
      const key = JSON.stringify([paragraphId, paragraphId ? null : blockId, atom.sourceId, atom.locator, atom.via, atom.rq,
        atom.locatorKind, atom.prefix, atom.suffix, atom.suppressAuthor, atom.position, atom.footnote, atom.purpose]);
      const row = counts.get(key) ?? { ...atom, blockId, paragraphId, beforeCount: 0, afterCount: 0 };
      counts.set(key, { ...row, [field]: row[field] + 1 });
    }
  }
  count(before, left, "beforeCount");
  count(after, right, "afterCount");
  const changed = [...counts.values()].filter((row) => row.beforeCount !== row.afterCount);
  return changed.length ? changed : undefined;
}
