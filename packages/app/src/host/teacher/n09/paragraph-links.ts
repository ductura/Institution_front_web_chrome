import type { CommentThread } from "@/client/comments";
import type { ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { withFootnoteContent } from "@/domain/citation/footnote-words";
import { deriveBibliography } from "../../../../../editor-core/src/document/citation/index.ts";
import { DEFAULT_REFERENCE_STYLE } from "../submissions/work-style";
import { resolveTextAnchor } from "@/domain/collaboration";
import { atomLabel, nodeText, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";

export type LinkSnapshot = {
  nodes: readonly DocumentNodeV3[] | null;
  id: string;
  complete: boolean;
  sources?: readonly unknown[];
  revision?: number | null;
};

// Only the final raw step of a revision can carry its comments. The player
// may have joined several steps into one visible change.
export function paragraphRevision(entries: readonly ReplayPlayerEntry[], step: number) {
  const end = entries[step - 1];
  const next = entries[step];
  if (end?.entry !== "change" || end.change.index !== step) return null;
  if (next && (next.entry !== "change" || next.change.segment === end.change.segment)) return null;
  return end.change.segment + 1;
}

// A reply can belong to a later revision, and secondary anchors have no
// revision of their own. Use only the original, still visible comment.
export function paragraphComments(node: DocumentNodeV3, revision: number, threads: readonly CommentThread[]) {
  const text = nodeText(node);
  return threads.flatMap(({ anchor, number, revision: at, comments }) => {
    const first = comments[0];
    if (at !== revision || !anchor || !first?.body || first.deletedWindow !== null) return [];
    if (resolveTextAnchor(anchor, node.id, text).status !== "exact") return [];
    return [number];
  });
}

type Place = { node: DocumentNodeV3; position: number };

// Same destinations as the editor's export labels. Rich blocks project to plain paragraphs in replay.
function destination(node: DocumentNodeV3) {
  const block = replayRichBlock(node) ?? node;
  return block.type === "heading" || block.type === "image" || block.type === "table"
    || block.type === "formula" || block.type === "codeBlock" || (block.type === "box" && block.kind !== "proof");
}

// The work's own list of literature as the snapshot cites it, in the order of the default style.
function literature(nodes: readonly DocumentNodeV3[], byId: ReadonlyMap<string, object | null>) {
  const cited = nodes.flatMap(node => withFootnoteContent(node.children)).filter(child => child.type === "citation" && byId.get(child.sourceId));
  const sources = [...byId.values()].filter(source => source !== null);
  try {
    const { entries } = deriveBibliography(
      { schemaVersion: 2, nodes: [{ children: cited }], sources } as unknown as Parameters<typeof deriveBibliography>[0],
      DEFAULT_REFERENCE_STYLE.style);
    return entries.map(({ sourceId, text }) => ({ sourceId: String(sourceId), text }));
  } catch {
    return []; // a source the style cannot write out: the citation then stays plain text
  }
}

/** R-150. Only direct references in one snapshot, never similarity of wording or a neighbouring revision. */
export function paragraphLinks({ nodes, id, complete, sources = [] }: LinkSnapshot) {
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
  // An ambiguous id must not silently give even a nested citation the first title.
  const byId = new Map<string, object | null>();
  for (const source of sources) {
    if (!source || typeof source !== "object" || !("id" in source) || typeof source.id !== "string") continue;
    byId.set(source.id, byId.has(source.id) ? null : source);
  }
  const unique = [...byId.values()].filter(source => source !== null);
  const notes = selected.node.children.flatMap(child => child.type === "footnote" ? [atomLabel(child, unique)] : []);
  const citations = [];
  let missing = 0;
  for (const child of withFootnoteContent(selected.node.children)) {
    if (child.type !== "citation") continue;
    const source = byId.get(child.sourceId);
    if (!source) {
      unresolved++;
      missing++;
      continue;
    }
    const title = "title" in source && typeof source.title === "string" ? source.title : "";
    citations.push({ sourceId: child.sourceId, label: atomLabel(child, [source]), title });
  }
  return { node: selected.node, citations, missing, literature: citations.length ? literature(nodes, byId) : [], notes, position: selected.position, outgoing: [...outgoing], incoming: [...incoming], sameBlock, broken: complete ? unresolved : 0, unknown: complete ? 0 : unresolved };
}
