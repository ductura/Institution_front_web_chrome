// M8 v1, paired with Institution_server/server/evidence/ordinary-import.ts.
// Only the unfiltered work.imports.post content can stand in for the reader's
// document. Never reconstruct it from the displayed blocks or the DOCX review.
import { REVISION_ZERO_V4_JCS, REVISION_ZERO_V5_JCS } from "../document/document/revision-zero";
import { isNodeId, type CanonicalDocumentV4Plus } from "../document/document/schema";
import { validateVersionedDocument } from "../document/document/validate";
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { canonicalizeJcs } from "../document/forensics/jcs";

type Input = {
  before: unknown; // Canonical document immediately before the event.
  steps: readonly unknown[]; // All parsed steps, including appended transactions.
  content: unknown; // The original schema 2 document, with its reader IDs.
};

function appendPosition(before: CanonicalDocumentV4Plus): number | null {
  const zero = before.schemaVersion === 4 ? REVISION_ZERO_V4_JCS : REVISION_ZERO_V5_JCS;
  if (canonicalizeJcs(before) === zero) return 0;
  // The open slice rejoins only the last paragraph. Earlier blocks and
  // inline marks affect neither the join nor the size of the imported slice.
  const last = before.nodes.at(-1);
  if (last?.type !== "paragraph" || last.align !== undefined || last.indent !== undefined) return null;
  let size = 0;
  for (const node of before.nodes) {
    if (node.type !== "paragraph" && node.type !== "heading") return null;
    if (!node.children.length || ("variantGroup" in node && node.variantGroup !== undefined)) return null;
    for (const run of node.children) {
      if (run.type !== "text" || !run.text.length) return null;
      size += run.text.length; // ProseMirror positions count UTF-16 units.
    }
    size += 2;
  }
  return size ? size - 1 : null;
}

// SHA-256 of the removed initial paragraph in each editor schema.
const removed = {
  4: "4816c30b2bd2632cb50bc18cb0661dcb951358533a0be388d250479efab2d990",
  5: "02d601f6057d3d925e9be17f31b3ad5a5662d8c810e920a51f0775be2f29cce6",
};

const importMarks = new Set(["", "bold", "italic", "bold,italic"]);

/** Content only. The caller checks server support, confirmation, base revision and segment boundary. */
export function matchesOrdinaryImport({ before, steps, content }: Input): boolean {
  try {
    const base = typeof before === "object" && before !== null && "schemaVersion" in before && before.schemaVersion === 5
      ? validateDocumentV5(before) : validateDocumentV4(before);
    const preview = validateVersionedDocument(content);
    if (!base.ok || !preview.ok || preview.doc.schemaVersion !== 2 || preview.doc.sources.length ||
        canonicalizeJcs(base.doc) !== canonicalizeJcs(before) || canonicalizeJcs(preview.doc) !== canonicalizeJcs(content)) return false;
    const from = appendPosition(base.doc);
    const nodes = preview.doc.nodes;
    const fresh = from === 0;
    const offset = fresh ? 2 : 1;
    if (from === null || !nodes.length || steps.length !== nodes.length + offset) return false;

    const attrs = (nodeId: string | null) => ({
      nodeId, variantGroup: null, ...(base.doc.schemaVersion === 5 ? { align: null, indent: null } : {}),
    });
    const blocks: unknown[] = fresh ? [] : [{ type: "paragraph", attrs: attrs(base.doc.nodes.at(-1)!.id) }];
    const ids = new Set(base.doc.nodes.map(node => node.id.toLowerCase()));
    const assignments = [];
    let pos = fresh ? 0 : from + 1;
    for (const [index, node] of nodes.entries()) {
      const runs = [];
      let previousMarks: string | undefined;
      let textLength = 0;
      let hasText = false;
      for (const run of node.children) {
        if (run.type !== "text" || !run.text.length) return false;
        const key = run.marks.join(",");
        if (!importMarks.has(key) || key === previousMarks) return false;
        previousMarks = key;
        textLength += run.text.length;
        hasText ||= run.text.trim() !== "";
        runs.push({ type: "text", text: run.text, ...(run.marks.length > 0 && { marks: run.marks.map(type => ({ type })) }) });
      }
      if (!hasText) return false;
      const assign = steps[index + offset];
      if (typeof assign !== "object" || assign === null || !("value" in assign) ||
          !isNodeId(assign.value) || ids.has(assign.value.toLowerCase())) return false;
      ids.add(assign.value.toLowerCase());
      // Document v2 has four text block types. Only v5 emits the default
      // list depth explicitly, and only paragraphs have a variant group.
      const attributes = node.type === "paragraph" ? attrs(null)
        : node.type === "heading" ? { nodeId: null, level: node.level }
        : node.type === "bulletItem" && base.doc.schemaVersion === 5 ? { nodeId: null, level: null }
        : { nodeId: null };
      blocks.push({ type: node.type, attrs: attributes, content: runs });
      assignments.push({ stepType: "attr", attr: "nodeId", pos, value: assign.value });
      pos += textLength + 2;
    }
    const slice = fresh ? { content: blocks } : { content: blocks, openStart: 1, openEnd: 1 };
    const expected: unknown[] = [{ stepType: "replace", from, to: from, slice }];
    if (fresh) expected.push({ stepType: "replace", from: pos, to: pos + 2, removedSha256: removed[base.doc.schemaVersion] });
    return canonicalizeJcs(steps) === canonicalizeJcs([...expected, ...assignments]);
  } catch {
    // Invalid JSON must never prevent an ordinary, unattributed save.
    return false;
  }
}
