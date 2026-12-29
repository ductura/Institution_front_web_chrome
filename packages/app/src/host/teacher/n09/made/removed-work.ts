import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { nodeText, replayBlocks, replayCover, replayRichBlock } from "@/components/replay/replay-view";
import { historiesOf } from "../video";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Removal = {
  readonly index: number;
  readonly segment: number;
  readonly id: string;
  readonly text: string;
};
type Target = {
  readonly player: Player;
  readonly role: "student" | "teacher";
  readonly editable: boolean;
  readonly submitted: boolean;
};
type Blocks = NonNullable<ReturnType<typeof replayBlocks>>;
const full = (node: Blocks[number]) => replayRichBlock(node) ?? node;

// Only unambiguous whole top-level paragraph deletions. A new id, a merge,
// a move into another container or a renamed block is not proof of deletion.
// Compare full blocks, including marks and atoms, not their displayed text.
function removed(before: Blocks, after: Blocks) {
  const prior = new Map(before.map(node => [node.id, JSON.stringify(full(node))]));
  const present = new Set(after.map(node => node.id));
  if (JSON.stringify(replayCover(before)) !== JSON.stringify(replayCover(after)) ||
    prior.size !== before.length || present.size !== after.length ||
    after.some(node => prior.get(node.id) !== JSON.stringify(full(node)))) return [];
  return before.filter(node => !present.has(node.id) && full(node).type === "paragraph");
}

/** R-12/R-107. Pass the original verified player before grouping for display.
 * Coordinates are raw steps and segments across all sessions. The returned
 * choices belong only to this read, even if another work has identical text. */
export function removedAcrossWork(player: Player) {
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const histories = historiesOf(changes, player.paragraphHistory);
  const candidates = new Map<number, Map<string, string>>();
  let complete = player.end === "complete" && !player.entries.some(e => e.entry === "gap" || e.change.stepsNotReceived)
    && changes.length === player.total && changes.every((change, i) => change.index === i + 1);
  for (const [id, entries] of histories) for (const e of entries) {
    if (e.entry !== "change" || e.after !== null || !e.before?.trim()) continue;
    const at = candidates.get(e.index) ?? new Map<string, string>();
    at.set(id, e.before);
    candidates.set(e.index, at);
  }

  const rows: Removal[] = [];
  for (const { index, segment, blockIds } of changes) {
    const at = candidates.get(index);
    if (!at) continue;
    const before = replayBlocks(player.documentBefore(index));
    const after = replayBlocks(player.documentAt(index));
    if (!before || !after) {
      complete = false;
      continue;
    }
    const touched = new Set(blockIds);
    for (const node of removed(before, after)) {
      const text = at.get(node.id);
      if (text && touched.has(node.id) && text === nodeText(node))
        rows.push(Object.freeze({ index, segment, id: node.id, text }));
    }
  }

  // This is a selection for a new edit, never a restore of an entire revision.
  // No dispatch, generated identity, reason, permission grant or stored marker.
  // A future writer must still recheck access and the exact head at save time.
  function select(row: Removal, target: Target) {
    if (!complete || !rows.includes(row) || target.player !== player || target.role !== "student" ||
      !target.editable || target.submitted) return null;
    const latest = replayBlocks(player.documentAt(player.total));
    if (!latest || latest.some(node => {
      const current = full(node);
      return current.id === row.id || (current.type === "box" && current.children.some(inner => inner.id === row.id));
    })) return null;
    const source = replayBlocks(player.documentBefore(row.index))?.find(node => node.id === row.id);
    if (!source || nodeText(source) !== row.text) return null;
    const paragraph = full(source);
    // Resolving references and notes against a different revision needs its
    // own proof. Never flatten such an atom to the adjacent plain text.
    if (paragraph.type !== "paragraph" || "variantGroup" in paragraph || paragraph.children.some(child => child.type !== "text")) return null;
    return { source: row, paragraph };
  }
  return { complete, rows: Object.freeze(rows), select };
}
