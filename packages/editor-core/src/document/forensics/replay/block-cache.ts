import { Fragment, type Node as PmNode } from "@tiptap/pm/model";

import { canonicalizeJcs, type JcsJsonValue } from "../jcs";

/**
 * What a replay keeps about the blocks an event did not touch (REPRO-BRZINA-WEB, the rule of Institution_server#2025).
 *
 * ProseMirror nodes never change and a step keeps every block it does not touch as the same object, so what was worked
 * out for a block holds for as long as that object is in the document. Only work inside one block is kept. Whatever
 * compares blocks with each other (their order and number, a repeated id) is worked out again for every document.
 */

/** Top-level blocks that hold no marked atom and passed ProseMirror's `check()`. */
const settled = new WeakSet<PmNode>();

/** The document a step produced, with `unmark` applied to each block and checked like `doc.check()`. */
export function settleBlocks(document: PmNode, unmark: (block: PmNode) => PmNode = (block) => block): PmNode {
  let changed = false;
  const blocks: PmNode[] = [];
  document.forEach((block) => {
    const next = settled.has(block) ? block : unmark(block);
    changed ||= next !== block;
    blocks.push(next);
  });
  const doc = changed ? document.copy(Fragment.from(blocks)) : document;
  // The order and number of blocks; when they do not plainly hold, the whole check decides, and reports.
  if (blocks[0] === undefined || !doc.type.validContent(doc.content)) {
    doc.check();
    return doc;
  }
  // The document's own attributes and marks, by the check itself over its first block.
  doc.copy(Fragment.from(blocks[0])).check();
  for (const block of blocks) {
    if (settled.has(block)) continue;
    block.check();
    settled.add(block);
  }
  return doc;
}

type BlockText = {
  readonly bytes: Uint8Array;
  /** Ids of the block and of the blocks inside it, in lower case, as the validators compare them. */
  readonly ids: readonly string[];
};

const encoder = new TextEncoder();
const COMMA = encoder.encode(",");
/** The paragraph that stands in for the blocks while the fields around them are read. */
const STAND_IN = { nodeId: "00000000-0000-4000-8000-000000000000" };

/**
 * UTF-8 bytes of `canonicalizeJcs(toCanonical(document))`, with the same refusals.
 *
 * Four rules look past one block, and they are applied to every document anew: it has a block, no id repeats at any
 * depth, the fields around the blocks (version, sources, cover) are valid, and the text stays within the JCS depth. The
 * rest of a block's form depends on the block alone, so its text is made once, by `toCanonical` itself. Whatever is
 * irregular goes through `toCanonical` whole, which alone decides how the document is refused.
 */
export function blockwiseBytes(toCanonical: (document: PmNode) => JcsJsonValue): (document: PmNode) => Uint8Array<ArrayBuffer> {
  const texts = new WeakMap<PmNode, BlockText>();

  const blockText = (document: PmNode, block: PmNode): BlockText => {
    const known = texts.get(block);
    if (known !== undefined) return known;
    const alone = toCanonical(document.type.create(null, block)) as { nodes: JcsJsonValue[] };
    const ids = [String(block.attrs.nodeId).toLowerCase()];
    block.descendants((child) => {
      if (child.isInline) return false;
      ids.push(String(child.attrs.nodeId).toLowerCase());
      return true;
    });
    // Written inside two arrays, the depth it has in the document, so the JCS depth limit is the same.
    const text = { bytes: encoder.encode(canonicalizeJcs([[alone.nodes[0]!]]).slice(2, -2)), ids };
    texts.set(block, text);
    return text;
  };

  /** The text before the blocks and after them. */
  const frameOf = (document: PmNode): { head: Uint8Array; tail: Uint8Array } => {
    const paragraph = document.type.schema.nodes.paragraph!.create(STAND_IN);
    const fields = toCanonical(document.copy(Fragment.from(paragraph))) as Record<string, JcsJsonValue>;
    const text = (keys: string[]) => keys.map((key) => `${JSON.stringify(key)}:${canonicalizeJcs([fields[key]!]).slice(1, -1)}`);
    const keys = Object.keys(fields).sort();
    const at = keys.indexOf("nodes");
    return {
      head: encoder.encode(`{${[...text(keys.slice(0, at)), '"nodes":['].join(",")}`),
      tail: encoder.encode(`${["]", ...text(keys.slice(at + 1))].join(",")}}`),
    };
  };

  /** `null` when an id repeats or there is no block. */
  const inParts = (document: PmNode): Uint8Array<ArrayBuffer> | null => {
    if (document.childCount === 0) return null;
    const { head, tail } = frameOf(document);
    const seen = new Set<string>();
    const parts: Uint8Array[] = [head];
    for (let index = 0; index < document.childCount; index++) {
      const { bytes, ids } = blockText(document, document.child(index));
      for (const id of ids) {
        if (seen.has(id)) return null;
        seen.add(id);
      }
      if (index > 0) parts.push(COMMA);
      parts.push(bytes);
    }
    parts.push(tail);
    const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
    let at = 0;
    for (const part of parts) {
      whole.set(part, at);
      at += part.length;
    }
    return whole;
  };

  return (document) => {
    let whole: Uint8Array<ArrayBuffer> | null;
    try {
      whole = inParts(document);
    } catch {
      whole = null;
    }
    return whole ?? encoder.encode(canonicalizeJcs(toCanonical(document)));
  };
}
