import type { Node } from "@tiptap/pm/model";

import type { TextNode } from "../../student/submission/work-read";
import { bibSources, missingFields } from "../bibliography/student/bibliography-model";
import { checkFormat } from "../format-check/format-check";
import type { RulesRead } from "../format-check/format-rules-port";
import { formatActions } from "./format-actions";
import { linesOf } from "../format-check/panel-model";

/** One snapshot on opening. Never serialize the whole document on a keystroke. */
export function lektaCheck(doc: Node, read: RulesRead | null) {
  const sources = bibSources({ attrs: doc.attrs });
  const incomplete = sources.map((s) => ({ id: s.id, label: s.label || s.title, missing: missingFields(s.raw) }))
    .filter((s) => s.missing.length > 0);
  const nodes: TextNode[] = [];
  const cited = new Set<string>();
  doc.forEach((block) => {
    if (!block.isTextblock) return;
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
  return { lines, fixes: formatActions(doc, read), sources: sources.length, used, minimum, incomplete };
}
