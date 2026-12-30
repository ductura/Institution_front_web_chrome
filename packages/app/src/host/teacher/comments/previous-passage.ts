import { createApi } from "@/client/api";
import type { TimeMachineBlock } from "@/client/time-machine";
import type { TextAnchor } from "@/domain/collaboration";
// Even a unique match may be text in an unrelated paragraph. Comparison
// blocks lack identifiers and may combine several paragraphs of a box.
export type PreviousPassage =
  | { kind: "textMatch"; revision: number; before: string; quote: string; after: string }
  | { kind: "notInVersion" | "unavailable" };

type Pair = Promise<TimeMachineBlock[] | null>;
export type PendingComparisons = Map<number, Pair>;

// A course teacher may compare revisions even when the previous submission is no
// longer served individually. The comparison has no node ids, so require a unique
// match in the old text at the original offsets and the exact context on both sides.
export function locatePrevious(blocks: TimeMachineBlock[], revision: number, anchor: TextAnchor, current: string): PreviousPassage {
  const { quote, prefix, suffix, startHint: start, endHint: end } = anchor;
  if (!quote || start < 0 || end !== start + quote.length ||
    !blocks.some(b => b.change !== "removed" && b.text === current)) return { kind: "notInVersion" };
  let match: PreviousPassage | undefined;
  for (const b of blocks) {
    if (b.change === "added" || b.text.slice(start, end) !== quote) continue;
    const before = b.text.slice(0, start), after = b.text.slice(end);
    if (!before.endsWith(prefix) || !after.startsWith(suffix)) continue;
    if (match) return { kind: "notInVersion" };
    match = { kind: "textMatch", revision, before, quote, after };
  }
  return match ?? { kind: "notInVersion" };
}

export async function previousPassage(documentId: string, from: number, to: number, anchor: TextAnchor,
  current: string, pending: PendingComparisons): Promise<PreviousPassage> {
  let request = pending.get(from);
  if (!request) {
    request = createApi()("work.compare.get", {
      params: { documentId }, query: { from: String(from), to: String(to) }, body: undefined,
    }).then(r => r.ok && r.body.from === from && r.body.to === to ? r.body.blocks : null)
      .catch(() => null).finally(() => pending.delete(from));
    pending.set(from, request);
  }
  const blocks = await request;
  return blocks ? locatePrevious(blocks, from, anchor, current) : { kind: "unavailable" };
}
