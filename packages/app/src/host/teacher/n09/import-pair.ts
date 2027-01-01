import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { replayBlocks, replayRichBlock } from "@/components/replay/replay-view";

import { n09Messages as m } from "./messages.hr";
import type { changeTexts } from "./panel-model";
import { evidenceOf } from "./evidence";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Texts = ReturnType<typeof changeTexts>;
type Json = Record<string, unknown>;
const object = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

// The first image has exactly one more paragraph, with no identifier. The next
// differs only by giving it the recorded id. An existing paragraph newly marked
// as imported, a moved paragraph or a wider replacement cannot establish this.
function appended(player: Player, at: number, id: string, text: string) {
  const before = player.documentBefore(at), first = player.documentAt(at), second = player.documentAt(at + 1);
  if (!object(before) || !object(first) || !object(second) || !Array.isArray(first.content)) return null;
  const last: unknown = first.content.at(-1);
  if (!object(last) || last.type !== "paragraph" || !object(last.attrs) || last.attrs.nodeId !== null) return null;
  const rest: unknown[] = first.content.slice(0, -1);
  if (JSON.stringify({ ...first, content: rest }) !== JSON.stringify(before)) return null;
  const named = { ...last, attrs: { ...last.attrs, nodeId: id } };
  if (JSON.stringify({ ...first, content: [...rest, named] }) !== JSON.stringify(second)) return null;
  const blocks = replayBlocks(second);
  const node = blocks?.at(-1);
  if (!blocks || !node || node.id !== id || blocks.slice(0, -1).some(b => b.id === id)) return null;
  const block = replayRichBlock(node);
  if (block?.type !== "paragraph" || !block.children.every(c => c.type === "text" && c.marks.includes("imported"))) return null;
  return block.children.map(c => c.type === "text" ? c.text : "").join("") === text ? blocks.length : null;
}

const plain = (c: ReplayPlayerChange) => c.source === "unattributed" && !evidenceOf(c) && !c.stepsNotReceived
  && !c.studio && !c.suggestion && !c.restore && !c.resolution && !c.citationChanges && !c.sourceChanges && !c.sourceOrder;

// Only the presentation moves the excerpt. Histories, numbering and the
// unobserved event source remain unchanged. Read documents only for candidates.
export function importDisplay(player: Player, changes: readonly ReplayPlayerChange[], texts: Texts): Texts {
  let display: Texts | undefined;
  const gaps = new Set(player.entries.flatMap(e => e.entry === "gap" ? [e.beforeIndex] : []));
  for (const [i, first] of changes.entries()) {
    if (first.kind !== "insert" || !plain(first) || !Number.isSafeInteger(first.segment) || first.segment < 0 ||
        !first.sequence || !Number.isSafeInteger(first.sequence) || first.sequence < 1) continue;
    const second = changes[i + 1];
    if (!second || second.index !== first.index + 1 || second.kind !== "structure" || !plain(second) ||
        second.sequence !== first.sequence || second.segment !== first.segment || second.blockIds.length !== 1 ||
        gaps.has(first.index) || gaps.has(second.index)) continue;
    const adjacent = (c?: ReplayPlayerChange) => c?.segment === first.segment && c.sequence === first.sequence;
    if (adjacent(changes[i - 1]) || adjacent(changes[i + 2])) continue;
    const a = texts.get(first.index), b = texts.get(second.index);
    if (a?.inserted || a?.removed || a?.footnotes || !b?.inserted || b.removed || b.footnotes) continue;
    const id = second.blockIds[0]!;
    const ordinal = appended(player, first.index, id, b.inserted);
    if (ordinal === null) continue;
    display ??= new Map(texts);
    display.set(first.index, { inserted: b.inserted, removed: "", marked: { id, ordinal, label: m.importMarked, spoken: m.importSpoken } });
    display.set(second.index, { inserted: "", removed: "", marked: { id, ordinal, label: m.importId, spoken: m.importId } });
  }
  return display ?? texts;
}
