/**
 * Queued segments that no reader of the format takes, written again in the form it does take.
 *
 * Before the Undo of a removed box was written correctly (`newInside` in `capture-rewrite.ts`), the paragraphs of a box
 * a slice brings kept their ids. The server refuses such a segment for good, and every later row is chained to it, so
 * nothing of the work is sent again. Only that is changed here: the id leaves the slice and comes back in an `attr`
 * step right after it, as the recorder writes it now. The changes, their order, sources and documents stay as they
 * were, which a replay of every event's hash proves. The bytes of a row differ, so its hash and the
 * `predecessorSegmentHash` of the rows behind it do too. Never for a row the server may have accepted.
 *
 * The other such form is `null` for an optional attribute a mark does not have (`mark-attrs.ts`): it leaves the step.
 */
import type { Node as PmNode } from "@tiptap/pm/model";

import { parseEditSteps } from "../document/document/edit-step";
import { sha256WebCrypto } from "../document/forensics/crypto";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { canonicalEvidenceSegment, type EvidenceEvent, type EvidenceSegment } from "../document/forensics/evidence-segment-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { applyPmStep } from "../document/forensics/replay/edit-steps-v1-rules";
import { academicStepFormat, createBrowserAcademicReplayer, mapStepAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { withoutEmptyMarkAttrs } from "../document/forensics/replay/mark-attrs";
import { noPause, type MainThreadPause } from "./main-thread-pause";

export type QueuedSegment = { readonly segment: Uint8Array; readonly segmentHash: string };

export type RewrittenSegment = {
  /** The hash of the queued row this one takes the place of. */
  was: string;
  bytes: Uint8Array;
  sha256: string;
  /** Per event, for each step the index of the old step it comes from: a step keeps the time of its change. */
  origins: readonly (readonly number[])[];
};

type Json = Record<string, unknown>;
type Item = { attrs?: Json; content?: Item[] };

const isId = (item: Item) => item.attrs?.nodeId !== undefined && item.attrs.nodeId !== null;

/** The step without the ids of blocks inside the blocks of its slice; null when it names none. */
function withoutInnerIds(step: Json): Json | null {
  const slice = step.slice as Item | undefined;
  if (!slice?.content?.some((item) => item.content?.some(isId))) return null;
  return {
    ...step,
    slice: {
      ...slice,
      content: slice.content.map((item) => item.content?.some(isId)
        ? { ...item, content: item.content.map((child) => isId(child) ? { ...child, attrs: { ...child.attrs, nodeId: null } } : child) }
        : item),
    },
  };
}

/** An `attr` step for every block of `held` without the id its peer in `wanted` has; the trees differ in ids only. */
function idSteps(wanted: PmNode, held: PmNode): Json[] {
  const steps: Json[] = [];
  held.descendants((block, pos) => {
    if (block.isInline) return false;
    const id: unknown = wanted.nodeAt(pos)?.attrs.nodeId;
    if (block.attrs.nodeId === null && typeof id === "string") steps.push({ stepType: "attr", pos, attr: "nodeId", value: id });
    return !block.isTextblock;
  });
  return steps;
}

/**
 * `queued`, oldest first, on `start`, the document before the first of them: from the first row that has to change to
 * the last, each written again. Null when none has to, or when the result does not replay to every recorded hash:
 * the rows then stay exactly as they are.
 */
export async function rewriteQueuedSegments(
  queued: readonly QueuedSegment[], start: JcsJsonValue, version: 4 | 5, pause: MainThreadPause = noPause,
): Promise<RewrittenSegment[] | null> {
  const format = academicStepFormat[version];
  const refused = (event: EvidenceEvent) => {
    const read = parseEditSteps(format, event.steps);
    return !read.ok && read.code === "new_block_has_id";
  };
  const hasEmptyMarkAttrs = (event: EvidenceEvent) => (event.steps as readonly Json[]).some((step) => withoutEmptyMarkAttrs(step) !== step);
  try {
    const segments = queued.map(({ segment }) => JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(segment)) as EvidenceSegment);
    const first = segments.findIndex((segment) => segment.events.some((event) => refused(event) || hasEmptyMarkAttrs(event)));
    if (first < 0) return null;

    const replayer = createBrowserAcademicReplayer(version);
    let doc = replayer.load(start);
    const written: EvidenceSegment[] = [];
    const rewritten: RewrittenSegment[] = [];
    for (const [index, segment] of segments.entries()) {
      const events: EvidenceEvent[] = [];
      const origins: number[][] = [];
      for (const stored of segment.events) {
        await pause();
        const event = hasEmptyMarkAttrs(stored)
          ? { ...stored, steps: (stored.steps as readonly Json[]).map(withoutEmptyMarkAttrs) } as EvidenceEvent
          : stored;
        if (!refused(event)) {
          doc = await replayer.apply(doc, event);
          events.push(event);
          origins.push(event.steps.map((_, i) => i));
          continue;
        }
        const steps: Json[] = [];
        const from: number[] = [];
        for (const [i, step] of (event.steps as readonly Json[]).entries()) {
          const bare = withoutInnerIds(step);
          const next = await replayer.apply(doc, { ...event, steps: [bare ?? step] } as EvidenceEvent);
          const added: Json[] = [];
          if (bare !== null) {
            const { removedSha256: _hash, ...plain } = step;
            added.push(...idSteps(applyPmStep(doc, { ...plain, slice: mapStepAtoms(doc.type.schema, step.slice, true) }), next));
          }
          doc = added.length === 0 ? next : await replayer.apply(next, { ...event, steps: added } as EvidenceEvent);
          steps.push(bare ?? step, ...added);
          from.push(i, ...added.map(() => i));
        }
        events.push({ ...event, steps } as EvidenceEvent);
        origins.push(from);
      }
      if (index < first) {
        written.push(segment);
        continue;
      }
      const before = rewritten.at(-1);
      const next = { ...segment, events, ...(before && { predecessorSegmentHash: before.sha256 }) } as EvidenceSegment;
      const bytes = new TextEncoder().encode(canonicalEvidenceSegment(next, format));
      written.push(next);
      rewritten.push({ was: queued[index]!.segmentHash, bytes, sha256: await sha256WebCrypto(new TextDecoder().decode(bytes)), origins });
    }
    // The proof: from the same document, every event of every row still ends in the document it recorded.
    return (await replayEvidenceSegmentsV2(start, written, replayer, pause)).ok ? rewritten : null;
  } catch {
    return null;
  }
}
