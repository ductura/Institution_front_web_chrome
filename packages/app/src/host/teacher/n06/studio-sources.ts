import { cellCitationsOf } from "@/domain/document/schema";
import { sourceLabel } from "../../editor/bibliography/teacher/literature-model";

type Obj = Record<string, unknown>;
const isRecord = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
export type StudioSource = { id: string; name: string; who: string; year: string; blocks: string[] };

// Pass only bibliographic metadata and passage links. In particular, proof images,
// requests, notes, URLs and the canonical document belong outside the frame.
export function studioSources(doc: unknown): StudioSource[] {
  if (!isRecord(doc) || !Array.isArray(doc.sources)) return [];
  const sources = new Map<string, StudioSource>();
  for (const raw of doc.sources) {
    if (!isRecord(raw) || typeof raw.id !== "string" || !raw.id || sources.has(raw.id)
      || typeof raw.title !== "string" || !raw.title.trim()) continue;
    sources.set(raw.id, {
      id: raw.id, name: raw.title.trim(), who: sourceLabel({ authors: raw.authors }),
      year: Number.isInteger(raw.year) ? String(raw.year) : "", blocks: [],
    });
  }
  if (Array.isArray(doc.nodes)) {
    const queue: unknown[] = [...doc.nodes];
    for (const block of queue) {
      if (!isRecord(block)) continue;
      // R-79: a table names its sources beside its rows.
      const children: readonly unknown[] = block.type === "table" ? cellCitationsOf(block)
        : Array.isArray(block.children) ? block.children : [];
      if (block.type === "box") { queue.push(...children); continue; }
      if (typeof block.id !== "string") continue;
      const linked = new Set<string>();
      // ED-POB-38: a formatted footnote keeps its citations in `content`.
      const inline: unknown[] = children.flatMap((node: unknown) =>
        isRecord(node) && node.type === "footnote" && Array.isArray(node.content) ? node.content : [node]);
      for (const node of inline) {
        if (isRecord(node) && node.type === "citation" && typeof node.sourceId === "string") linked.add(node.sourceId);
      }
      for (const id of linked) sources.get(id)?.blocks.push(block.id);
    }
  }
  return [...sources.values()];
}
