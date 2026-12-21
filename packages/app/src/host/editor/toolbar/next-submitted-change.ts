import type { Editor } from "@tiptap/core";
import { validateDocumentV4, validateDocumentV5, validateVersionedDocument } from "@/domain/document";
import { readTimeMachineVersion, readTimeMachineVersions } from "@/client/time-machine";
import { CITATION_MARK, readReviewDoc } from "@/components/editor/review/model";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { historyRows } from "../work-history/work-history";

type Block = ReturnType<typeof readReviewDoc>["blocks"][number];
const keyOf = (block: Block) => `${block.kind === "heading" ? "# " : ""}${block.text.trim()}`;

/** One paragraph whose text differs; `block` is where it stands now, null once it is removed. */
export type SubmittedChange = { block: Block | null; before: string; after: string; heading: string | null };
export type SubmittedChanges =
  | { kind: "ready"; added: Block[]; removed: Block[]; label: string; changes: SubmittedChange[] }
  | { kind: "notice"; message: string; unsent?: true };

type Doc = ReturnType<typeof readReviewDoc>;
const headingOf = (doc: Doc, block: Block) => doc.chapters[block.chapter]?.title || null;
// A citation has no words of its own in the model, only a mark; here it has to be readable.
const readable = (block: Block) => block.text.replaceAll(CITATION_MARK, "[citat]").trim();

/** The sample's `draftDiff` pairing: by the paragraph's id, the current order first, then what was removed. A paragraph that only
 *  got a new id (cut and pasted) is not a change. */
export function pairChanges(baseline: Doc, current: Doc): SubmittedChange[] {
  const ids = new Set(current.blocks.flatMap((block) => block.id ?? []));
  const old = new Map(baseline.blocks.flatMap((block) => (block.id === null ? [] : [[block.id, block] as const])));
  const unpaired = baseline.blocks.filter((block) => block.id === null || !ids.has(block.id));
  const changes: SubmittedChange[] = [];
  for (const block of current.blocks) {
    const after = readable(block);
    const paired = block.id === null ? undefined : old.get(block.id);
    if (!paired) {
      const same = unpaired.findIndex((other) => readable(other) === after);
      if (same !== -1) { unpaired.splice(same, 1); continue; }
    }
    const before = paired ? readable(paired) : "";
    if (before !== after) changes.push({ block, before, after, heading: headingOf(current, block) });
  }
  for (const block of unpaired) {
    const before = readable(block);
    if (before) changes.push({ block: null, before, after: "", heading: headingOf(baseline, block) });
  }
  return changes;
}

export async function readSubmittedChanges(editor: Editor, documentId: string): Promise<SubmittedChanges | null> {
  const unavailable = "Prethodno slanje nije dostupno za usporedbu.";
  const versions = await readTimeMachineVersions(documentId);
  if (versions.kind !== "ready") return { kind: "notice", message: unavailable };
  const latest = versions.versions.filter((version) => version.kind === "submission")
    .reduce<number>((revision, version) => Math.max(revision, version.revision), 0);
  if (!latest) return { kind: "notice", message: "Rad još nije slan mentoru, pa nema s čim usporediti.", unsent: true };
  const saved = await readTimeMachineVersion(documentId, latest);
  if (saved.kind !== "ready") return { kind: "notice", message: unavailable };
  if (editor.isDestroyed) return null;

  try {
    const raw: unknown = JSON.parse(saved.document);
    const previous = validateVersionedDocument(raw);
    const v4 = validateDocumentV4(raw);
    const v5 = validateDocumentV5(raw);
    const doc = previous.ok ? previous.doc : null;
    const json = v5.ok ? canonicalToTiptapV4(v5.doc) : v4.ok ? canonicalToTiptapV4(v4.doc)
      : doc?.schemaVersion === 3 ? canonicalToTiptapV3(doc)
      : doc?.schemaVersion === 2 ? canonicalToTiptapV2(doc) : doc ? canonicalToTiptap(doc) : null;
    if (!json) return { kind: "notice", message: unavailable };
    const baseline = readReviewDoc(editor.schema.nodeFromJSON(json));
    const current = readReviewDoc(editor.state.doc);
    const onlyIn = (blocks: readonly Block[], other: readonly Block[]) => {
      const keys = new Set(other.map(keyOf));
      return blocks.filter((block) => block.text.trim() && !keys.has(keyOf(block)));
    };
    return {
      kind: "ready", added: onlyIn(current.blocks, baseline.blocks), removed: onlyIn(baseline.blocks, current.blocks),
      label: historyRows(versions.versions, versions.more).find((row) => row.revision === latest)!.name,
      changes: pairChanges(baseline, current),
    };
  } catch {
    return { kind: "notice", message: unavailable };
  }
}

export function jumpToChangedBlock(editor: Editor, block: Block): void {
  if (editor.isDestroyed) return;
  const found = readReviewDoc(editor.state.doc).blocks.find((current) =>
    block.id !== null ? block.id === current.id : block.pos === current.pos && keyOf(block) === keyOf(current),
  );
  if (found) editor.chain().focus().setTextSelection(found.pos + 1).scrollIntoView().run();
}

export async function goToNextSubmittedChange(editor: Editor, documentId: string, direction: 1 | -1 = 1): Promise<string | null> {
  const changes = await readSubmittedChanges(editor, documentId);
  if (!changes) return null;
  if (changes.kind === "notice") return changes.message;
  if (!changes.added.length) return "Od zadnjeg slanja nema novih ili izmijenjenih odlomaka.";
  const from = editor.state.selection.from;
  // Forward: the first changed block after the caret; backward: the last one before it. Both wrap round.
  const before = changes.added.map((block) => block.pos + 1 < from);
  const next = direction === 1 ? changes.added.findIndex((block) => block.pos + 1 > from) : before.lastIndexOf(true);
  const index = next === -1 ? (direction === 1 ? 0 : changes.added.length - 1) : next;
  jumpToChangedBlock(editor, changes.added[index]!);
  return `Promjena ${index + 1} od ${changes.added.length}`;
}
