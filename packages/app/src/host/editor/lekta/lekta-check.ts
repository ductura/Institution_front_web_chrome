import type { Node } from "@tiptap/pm/model";

import type { TextNode } from "../../student/submission/work-read";
import { bibSources, missingFields } from "../bibliography/student/bibliography-model";
import { checkFormat } from "../format-check/format-check";
import type { RulesRead } from "../format-check/format-rules-port";
import { linesOf } from "../format-check/panel-model";
import { sourceIdsOn } from "@/domain/citation/cited-on";

/** One snapshot on opening. Never serialize the whole document on a keystroke. */
export function lektaCheck(doc: Node, read: RulesRead | null) {
  const sources = bibSources({ attrs: doc.attrs });
  const incomplete = sources.map((s) => ({ id: s.id, label: s.label || s.title, missing: missingFields(s.raw) }))
    .filter((s) => s.missing.length > 0);
  const nodes: TextNode[] = [];
  const cited = new Set<string>();
  const starts: number[] = [];
  doc.forEach((block, pos) => {
    for (const id of sourceIdsOn(block)) cited.add(id);
    if (!block.isTextblock) return;
    starts.push(pos + 1);
    const type = block.type.name === "heading" ? "heading" : "paragraph";
    nodes.push({ type, children: [{ text: block.textBetween(0, block.content.size, "", " "), marks: [] }] });
    block.forEach((leaf) => {
      if (leaf.type.name === "citation") cited.add(leaf.attrs.sourceId);
    });
  });
  const used = sources.filter((s) => cited.has(s.id)).length;
  const rules = read?.kind === "ready" ? read.rules : null;
  const result = rules && checkFormat(nodes, rules);
  // Only surface supported text checks. A formatted native source may be cited many times.
  const fpzg = read?.kind === "ready" && read.faculty?.citationStyle === "fpzg";
  const native = Array.isArray(doc.attrs.sources);
  const lines = result ? linesOf(result).filter((line) => line.id === "words" || line.id === "sections"
    || (line.id === "sources" && !native)
    || (line.id === "citations" && fpzg && result.items.some((i) => i.id === "citations" && i.status === "deviation"))) : [];
  const minimum = native ? rules?.minSources ?? 0 : 0;
  // Match exactly the example from the format check, even if a heading or the
  // bibliography contains the same characters. Never select over a native atom.
  const hit = fpzg && result?.firstCitation;
  let citation: { from: number; to: number } | null = null;
  if (hit && starts[hit.node] !== undefined) {
    const from = starts[hit.node]! + hit.offset;
    const to = from + hit.text.length;
    if (to <= doc.content.size && doc.textBetween(from, to, "", "") === hit.text) citation = { from, to };
  }
  return { lines, citation, sources: sources.length, used, minimum, incomplete };
}
