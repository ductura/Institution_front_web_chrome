import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { studioBlockLabel } from "@/client/replay-record/studio-origin";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";

type RecordPlayer = Extract<ReplayPlayer, { ok: true }>;
// ReplayPlayerChange still declares the earlier source vocabulary.
const imported = (source: EvidenceSourceV4) => source === "import";
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Reading a snapshot may decode the entire document. These are display work
// limits only. On exhaustion leave the original history intact and unlabelled.
const MAX_SNAPSHOTS = 32;
const MAX_NODES = 8192;

/** Check the raw record on demand, before mapping either row to a displayed
 * change. A Studio banner by itself or an ordinary file import is insufficient. */
export function studioParagraph(record: RecordPlayer, id: string) {
  if (!id || record.end !== "complete" || record.entries.length !== record.total) return null;
  const history = record.paragraphHistory(id);
  const first = history[0];
  if (first?.entry !== "change" || first.before !== null || !first.after || !first.studio || !imported(first.source)) return null;
  const lead = record.entries[first.index - 1];
  if (lead?.entry !== "change" || lead.change.sequence === undefined) return null;
  const { sequence, segment } = lead.change;
  let start = 0, end = 0;
  for (const [i, entry] of record.entries.entries()) {
    if (entry.entry !== "change" || entry.change.stepsNotReceived || entry.change.index !== i + 1) return null;
    const c = entry.change;
    if (c.segment !== segment || c.sequence !== sequence) continue;
    if (!imported(c.source) || c.restore || c.suggestion || c.resolution) return null;
    if (!start) {
      if (c.studio !== "insert") return null;
      start = c.index;
    } else if (c.index !== end + 1 || c.studio !== "continuation") return null;
    end = c.index;
  }
  if (!start || first.index < start || first.index > end || first.index + history.length > MAX_SNAPSHOTS) return null;

  // A paragraph removed from a box need not have its own top-level history.
  // Check earlier snapshots too, including the initial state and nested IDs.
  const key = id.toLowerCase();
  let budget = MAX_NODES;
  function matches(at: number, expected: boolean): boolean {
    const doc = record.documentAt(at);
    if (!object(doc) || !Array.isArray(doc.content)) return false;
    let found = false;
    function visit(nodes: unknown[], outer: boolean): boolean {
      for (const node of nodes) {
        if (--budget < 0 || !object(node)) return false;
        const value = object(node.attrs) ? node.attrs.nodeId : null;
        if (typeof value === "string" && value.toLowerCase() === key) {
          if (!expected || found || !outer || value !== id || node.type !== "paragraph" || studioBlockLabel(node)) return false;
          found = true;
        }
        if (Array.isArray(node.content) && !visit(node.content, false)) return false;
      }
      return true;
    }
    return visit(doc.content, true) && found === expected;
  }
  for (let i = 0; i < first.index; i++) if (!matches(i, false)) return null;
  if (!matches(end, true)) return null;
  let text = first.after;
  let previous = end;
  let edit: { index: number; anotherImport: boolean } | null = null;
  for (const item of history.slice(1)) {
    if (item.entry !== "change" || item.index <= previous || item.before !== text || item.after === null || !matches(item.index, true)) return null;
    const entry = record.entries[item.index - 1];
    if (entry?.entry !== "change" || entry.change.source !== item.source || entry.change.sequence === undefined) return null;
    if (!edit && item.before !== item.after) edit = { index: item.index, anotherImport: imported(item.source) };
    previous = item.index;
    text = item.after;
  }
  return { origin: first.index, edit };
}
