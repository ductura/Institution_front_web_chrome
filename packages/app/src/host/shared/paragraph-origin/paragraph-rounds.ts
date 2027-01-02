// IDE-N12: one paragraph through the submitted rounds. Each round is read as its own submitted version; the
// paragraph is found by its block id, and each round is compared with the one right before it.
import { createApi } from "@/client/api";

import { wordDiff, type WordPart } from "../text-diff/word-diff";
import { textBlocksOfDocument, type TextBlock } from "../provenance/marked-text";
import { openingOf } from "./model";

export type RoundRef = { readonly label: string; readonly revision: number };
/** `blocks` is null when the server does not give this reader the text of the round (a withdrawn submission). */
export type RoundText = { readonly label: string; readonly blocks: readonly TextBlock[] | null };

/** The blocks of one submitted version, "unavailable" if the reader may not have them, null if the read failed. The owner and the mentor read it as a version, a course teacher by the teacher route. */
export async function readRoundBlocks(documentId: string, revision: number): Promise<readonly TextBlock[] | "unavailable" | null> {
  const call = createApi();
  const params = { documentId, revision: String(revision) };
  const version = await call("work.version.get", { params, query: {}, body: undefined });
  let body: unknown = version.ok ? version.body : null;
  if (!version.ok) {
    if (version.status !== 404) return null;
    const submitted = await call("teacher.work.submission-version.get", { params, query: undefined, body: undefined });
    if (!submitted.ok) return submitted.status === 404 ? "unavailable" : null;
    body = submitted.body;
  }
  const read = body as { revision?: unknown; document?: unknown };
  if (read.revision !== revision || typeof read.document !== "string") return null;
  return textBlocksOfDocument(JSON.parse(read.document));
}

/** Every paragraph with text in any round, named by its latest text, in the order of the latest round. */
export function paragraphChoices(rounds: readonly RoundText[]): readonly { id: string; opening: string; inLatest: boolean }[] {
  const choices = new Map<string, { id: string; opening: string; inLatest: boolean }>();
  const latest = rounds.findLastIndex((round) => round.blocks !== null);
  for (let i = latest; i >= 0; i -= 1) {
    for (const block of rounds[i]!.blocks ?? []) {
      if (block.text.trim() === "" || choices.has(block.id)) continue;
      choices.set(block.id, { id: block.id, opening: openingOf(block.text), inLatest: i === latest });
    }
  }
  return [...choices.values()];
}

export type ParagraphStep =
  | { readonly label: string; readonly state: "absent" }
  | { readonly label: string; readonly state: "unavailable" }
  | { readonly label: string; readonly state: "first" | "added" | "same"; readonly text: string }
  | { readonly label: string; readonly state: "changed"; readonly before: string; readonly text: string; readonly parts: readonly WordPart[] | null };

export function paragraphHistory(rounds: readonly RoundText[], blockId: string): readonly ParagraphStep[] {
  const texts = rounds.map((round) => round.blocks?.find((block) => block.id === blockId)?.text);
  return rounds.map(({ label }, i): ParagraphStep => {
    const text = texts[i];
    if (rounds[i]!.blocks === null) return { label, state: "unavailable" };
    if (text === undefined) return { label, state: "absent" };
    if (i === 0 || rounds[i - 1]!.blocks === null) return { label, state: "first", text };
    const before = texts[i - 1];
    if (before === undefined) return { label, state: "added", text };
    if (before === text) return { label, state: "same", text };
    return { label, state: "changed", before, text, parts: wordDiff(before, text) };
  });
}
