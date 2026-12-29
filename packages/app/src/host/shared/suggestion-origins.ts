import { createApi, type ApiOptions } from "@/client/api";
import type { Suggestion } from "@/components/editor/suggestions";
import type { TextBlock } from "./provenance/marked-text";

export type OriginSnapshot = {
  documentId: string;
  revision: number;
  blocks: readonly Pick<TextBlock, "id" | "text">[];
};
export type OriginNotice = { number: number; deletion: boolean };

// A verified snapshot and the authorised list for this work are supplied by the
// caller. The server alone confirms a binding. Text is only a consistency check.
// null = unavailable, [] = no binding shown for this particular revision.
export async function readSuggestionOrigins(
  snapshot: OriginSnapshot, proposals: readonly Suggestion[], current: () => boolean, options: ApiOptions = {},
): Promise<OriginNotice[] | null> {
  const { documentId, revision, blocks } = snapshot;
  if (!documentId || !Number.isSafeInteger(revision) || revision < 1 || !current()) return null;
  const listed = new Map(proposals.map(s => [s.id, s]));
  if (listed.size !== proposals.length || !proposals.some(s => s.state === "accepted")) return null;
  try {
    const reply = await createApi(options)("collaboration.suggestion-origins.post", {
      params: undefined, query: undefined, body: { documentId, revision },
    });
    if (!current() || !reply.ok || reply.body.revision !== revision) return null;
    const seen = new Set<string>();
    const result: OriginNotice[] = [];
    for (const range of reply.body.ranges) {
      const { suggestionId, nodeId, start, end, source } = range;
      const proposal = listed.get(suggestionId);
      if (source !== "teacher-suggestion" || !proposal || proposal.state !== "accepted" ||
        proposal.anchor.nodeId !== nodeId || seen.has(suggestionId)) return null;
      const matches = blocks.filter(b => b.id === nodeId);
      const text = matches[0]?.text;
      // The service counts UTF-16 units. An empty range is a removal, even at the end.
      if (matches.length !== 1 || text === undefined || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || end < start || end > text.length || text.slice(start, end) !== proposal.replacement ||
        splitsPair(text, start) || splitsPair(text, end)) return null;
      seen.add(suggestionId);
      result.push({ number: proposal.number, deletion: start === end });
    }
    return result;
  } catch {
    return null;
  }
}

function splitsPair(text: string, offset: number): boolean {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}
