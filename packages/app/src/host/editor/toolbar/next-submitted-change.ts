import type { Editor } from "@tiptap/core";
import { validateDocumentV4, validateDocumentV5, validateVersionedDocument } from "@/domain/document";
import { readTimeMachineVersion, readTimeMachineVersions } from "@/client/time-machine";
import { readReviewDoc } from "@/components/editor/review/model";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";

type Block = ReturnType<typeof readReviewDoc>["blocks"][number];
const keyOf = (block: Block) => `${block.kind === "heading" ? "# " : ""}${block.text.trim()}`;

export type SubmittedChanges = { kind: "ready"; added: Block[]; removed: Block[] } | { kind: "notice"; message: string };

export async function readSubmittedChanges(editor: Editor, documentId: string): Promise<SubmittedChanges | null> {
  const unavailable = "Prethodno slanje nije dostupno za usporedbu.";
  const versions = await readTimeMachineVersions(documentId);
  if (versions.kind !== "ready") return { kind: "notice", message: unavailable };
  const latest = versions.versions.filter((version) => version.kind === "submission")
    .reduce<number>((revision, version) => Math.max(revision, version.revision), 0);
  if (!latest) return { kind: "notice", message: "Rad još nije slan mentoru, pa nema s čim usporediti." };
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
    return { kind: "ready", added: onlyIn(current.blocks, baseline.blocks), removed: onlyIn(baseline.blocks, current.blocks) };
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
