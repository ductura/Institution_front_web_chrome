import { documentWordCountV4 } from "../../../../../editor-core/src/document/document/consumers-v4.ts";
import type { VersionedDocument } from "../../../../../editor-core/src/document/document/index.ts";
import type { CanonicalDocumentV4Plus } from "../../../../../editor-core/src/document/document/schema.ts";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { deriveChapters } from "../../../../../editor-core/src/outline/index.ts";
import type { WordRange } from "@ductura/ui";

export function chapterWordCounts(document: VersionedDocument | CanonicalDocumentV4Plus): ReadonlyMap<string, number> {
  const blocks = new Map(document.nodes.map((block) => [block.id, block]));
  const counts = new Map<string, number>();
  for (const chapter of deriveChapters(document as VersionedDocument).chapters) {
    const nodes = chapter.ownBlockIds.flatMap((id) => {
      const block = blocks.get(id);
      return block ? [block] : [];
    });
    // The same count as the status bar (v5); older blocks are counted the same way.
    counts.set(chapter.blockId, documentWordCountV4({ schemaVersion: 5, sources: [], nodes } as unknown as CanonicalDocumentV4Plus));
  }
  return counts;
}

type EditorDocument = { toJSON(): unknown };
const editorCounts = new WeakMap<EditorDocument, readonly number[]>();

/** Counts stay in projection order, including headings whose block ids are being minted. */
export function editorChapterWordCounts(document: EditorDocument): readonly number[] {
  const cached = editorCounts.get(document);
  if (cached) return cached;
  const canonical = tiptapToCanonicalV5(document.toJSON());
  const counts = canonical.ok ? [...chapterWordCounts(canonical.doc).values()] : [];
  editorCounts.set(document, counts);
  return counts;
}

export type ChapterTargets = ReadonlyMap<string, WordRange>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isLimit = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** The optional assignment-rules extension is keyed by stable heading block id. */
export function chapterTargetsOf(rules: unknown): ChapterTargets {
  const targets = new Map<string, WordRange>();
  if (!isRecord(rules) || !isRecord(rules.chapterWordRanges)) return targets;
  for (const [id, range] of Object.entries(rules.chapterWordRanges)) {
    if (!id || !isRecord(range)) continue;
    const { min, max } = range;
    if ((min !== null && !isLimit(min)) || (max !== null && !isLimit(max))) continue;
    if (min === null ? max === null : max !== null && min > max) continue;
    targets.set(id, { min, max });
  }
  return targets;
}
