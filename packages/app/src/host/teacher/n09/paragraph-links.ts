import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";

export type LinkSnapshot = { nodes: readonly DocumentNodeV3[] | null; id: string; complete: boolean };
type Place = { node: DocumentNodeV3; position: number };

// Same destinations as the editor's export labels. Rich blocks project to plain paragraphs in replay.
function destination(node: DocumentNodeV3) {
  const block = replayRichBlock(node) ?? node;
  return block.type === "heading" || block.type === "image" || block.type === "table"
    || block.type === "formula" || block.type === "codeBlock" || (block.type === "box" && block.kind !== "proof");
}

/** R-150. Only direct references in one snapshot, never similarity of wording or a neighbouring revision. */
export function paragraphLinks({ nodes, id, complete }: LinkSnapshot) {
  if (!nodes) return null;
  const places = new Map<string, Place>();
  for (const [index, node] of nodes.entries()) {
    if (places.has(node.id)) return null;
    places.set(node.id, { node, position: index + 1 });
  }
  const selected = places.get(id);
  if (!selected) return null;
  const outgoing = new Set<Place>();
  const incoming = new Set<Place>();
  let unresolved = 0;
  let sameBlock = false;
  for (const place of places.values()) {
    for (const child of place.node.children) {
      if (child.type !== "crossReference") continue;
      const target = places.get(child.targetId);
      if (place !== selected && target !== selected) continue;
      if (!target || !destination(target.node)) unresolved++;
      else if (target === place) sameBlock = true;
      else if (place === selected) outgoing.add(target);
      else incoming.add(place);
    }
  }
  return { position: selected.position, outgoing: [...outgoing], incoming: [...incoming], sameBlock, broken: complete ? unresolved : 0, unknown: complete ? 0 : unresolved };
}
