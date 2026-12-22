import type { Node as PmNode } from "@tiptap/pm/model";

import type { EvidenceEventV2 } from "@/domain/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import type { ReplayStepReplayer } from "./replay-timeline";

import type { AsyncEvidenceStepReplayerV2 } from "@/domain/forensics/evidence-replay-v2";
import { createBrowserEditStepsV1Replayer } from "../../../packages/editor-core/src/document/forensics/replay/edit-steps-v1-browser-replayer";
import { createBrowserAcademicReplayer } from "../../../packages/editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";

/**
 * The replay timeline's view of `ductus-edit-steps-v1` (DAN-344, contract on
 * #923 §4): every step of an event applied on its own, by the same rules and
 * in the same order as the browser replayer, so the document after each step
 * can be shown (D-143). Each step runs as an event of one step through
 * `createBrowserEditStepsV1Replayer().apply`; nothing here applies a step
 * itself. Browser-safe: no Node module.
 */

/** Ids of the top-level blocks of `document` that overlap `from..to`, or that contain `from` when the range is empty. */
function blocksBetween(document: PmNode, from: number, to: number): string[] {
  const ids: string[] = [];
  let pos = 0;
  document.forEach((block) => {
    const end = pos + block.nodeSize;
    const id: unknown = block.attrs.nodeId;
    if (typeof id === "string" && end > from && pos < Math.max(to, from)) ids.push(id);
    pos = end;
  });
  return ids;
}

function stepRange(step: unknown): { from: number; to: number } | null {
  if (typeof step !== "object" || step === null) return null;
  const { from, to, pos } = step as { from?: unknown; to?: unknown; pos?: unknown };
  // An attr step names the block that starts at `pos`.
  if (typeof pos === "number") return { from: pos, to: pos + 1 };
  if (typeof from === "number" && typeof to === "number") return { from, to };
  return null;
}

/**
 * `canonicalizeJcs(toCanonical(document))`, writing again only the blocks that
 * are not the very same (immutable) nodes as in the document before (ARH-R1).
 * `toCanonical` still checks the whole document every time, and a block's
 * canonical form depends on that block alone, so the text is the same byte for
 * byte. Only the last document's texts are kept.
 */
export function canonicalTextOf(toCanonical: (document: PmNode) => JcsJsonValue): (document: PmNode) => string {
  let last = new Map<PmNode, string>();
  return (document) => {
    const canonical = toCanonical(document);
    const nodes = (canonical as { nodes?: unknown }).nodes;
    // Without one canonical block for each block there is nothing to match them by.
    if (!Array.isArray(nodes) || nodes.length !== document.childCount) return canonicalizeJcs(canonical);
    const next = new Map<PmNode, string>();
    const blocks = nodes.map((node: unknown, i) => {
      const block = document.child(i);
      // Written inside two arrays, the depth it has in the document, so the JCS depth limit is the same.
      const text = last.get(block) ?? canonicalizeJcs([[node]]).slice(2, -2);
      next.set(block, text);
      return text;
    });
    last = next;
    const fields = canonical as { [key: string]: JcsJsonValue };
    const parts = Object.keys(fields).sort().map((key) =>
      `${JSON.stringify(key)}:${key === "nodes" ? `[${blocks.join(",")}]` : canonicalizeJcs([fields[key]]).slice(1, -1)}`);
    return `{${parts.join(",")}}`;
  };
}

/**
 * The timeline's view of any event replayer: every step of an event runs as
 * an event of one step through `replayer.apply`, so the rules are exactly the
 * replayer's own and nothing here applies a step itself.
 */
function replayStepsOf(replayer: AsyncEvidenceStepReplayerV2<PmNode>): ReplayStepReplayer<PmNode> {
  return {
    transactionFormat: replayer.transactionFormat,
    load: replayer.load,
    toCanonical: replayer.toCanonical,
    canonicalText: canonicalTextOf(replayer.toCanonical),
    toView: (document: PmNode) => document.toJSON() as JcsJsonValue,
    async *steps(document: PmNode, event: EvidenceEventV2) {
      let current = document;
      for (const step of event.steps) {
        const after = await replayer.apply(current, { ...event, steps: [step] });
        const range = stepRange(step);
        // The blocks the step touched before it, and where that range lies after it.
        const blockIds = new Set<string>();
        if (range !== null) {
          for (const id of blocksBetween(current, range.from, range.to)) blockIds.add(id);
          const end = Math.max(range.from, range.to + after.content.size - current.content.size);
          for (const id of blocksBetween(after, range.from, end)) blockIds.add(id);
        }
        current = after;
        yield { document: after, blockIds: [...blockIds].sort() };
      }
    },
    blockText(document: PmNode, blockId: string): string | null {
      let text: string | null = null;
      document.forEach((block) => {
        if (block.attrs.nodeId === blockId) text = block.textContent;
      });
      return text;
    },
  };
}

export function createBrowserReplayStepsV1(): ReplayStepReplayer<PmNode> {
  return replayStepsOf(createBrowserEditStepsV1Replayer());
}

/**
 * The same view of `ductus-edit-steps-v3` (INT-23): a work of document v3 is
 * replayed by the browser replayer of v3, the one the editor checks its own
 * segments with, so its sources, citations and footnotes are applied by the
 * same rules as in the work.
 */
export function createBrowserReplayStepsV3(): ReplayStepReplayer<PmNode> {
  return replayStepsOf(createBrowserAcademicReplayer(3));
}

/**
 * The same view of `ductus-edit-steps-v4`: a work written in the new editor
 * (document v4) is replayed by the browser replayer of v4, the one its own
 * segments are checked with.
 */
export function createBrowserReplayStepsV4(): ReplayStepReplayer<PmNode> {
  return replayStepsOf(createBrowserAcademicReplayer(4));
}

/** ED-OGL-POPISI: `ductus-edit-steps-v5` (document v5, list levels) by the browser replayer of v5, in the same way. */
export function createBrowserReplayStepsV5(): ReplayStepReplayer<PmNode> {
  return replayStepsOf(createBrowserAcademicReplayer(5));
}
