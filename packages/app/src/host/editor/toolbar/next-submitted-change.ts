import type { Editor } from "@tiptap/core";
import { validateDocumentV4, validateVersionedDocument } from "@/domain/document";
import { readTimeMachineVersion, readTimeMachineVersions } from "@/client/time-machine";
import { readReviewDoc } from "@/components/editor/review/model";
import { canonicalToTiptap } from "../../../../../editor-core/src/editor/interop";
import { canonicalToTiptapV2 } from "../../../../../editor-core/src/editor/interop-v2";
import { canonicalToTiptapV3 } from "../../../../../editor-core/src/editor/interop-v3";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";

type Block = ReturnType<typeof readReviewDoc>["blocks"][number];
const keyOf = (block: Block) => `${block.kind === "heading" ? "# " : ""}${block.text.trim()}`;

export async function goToNextSubmittedChange(editor: Editor, documentId: string): Promise<string | null> {
  const unavailable = "Prethodno slanje nije dostupno za usporedbu.";
  const versions = await readTimeMachineVersions(documentId);
  if (versions.kind !== "ready") return unavailable;
  const latest = versions.versions.filter((version) => version.kind === "submission")
    .reduce<number>((revision, version) => Math.max(revision, version.revision), 0);
  if (!latest) return "Rad još nije slan mentoru, pa nema s čim usporediti.";
  const saved = await readTimeMachineVersion(documentId, latest);
  if (saved.kind !== "ready") return unavailable;
  if (editor.isDestroyed) return null;

  try {
    const raw: unknown = JSON.parse(saved.document);
    const previous = validateVersionedDocument(raw);
    const v4 = validateDocumentV4(raw);
    const doc = previous.ok ? previous.doc : null;
    const json = v4.ok ? canonicalToTiptapV4(v4.doc)
      : doc?.schemaVersion === 3 ? canonicalToTiptapV3(doc)
      : doc?.schemaVersion === 2 ? canonicalToTiptapV2(doc) : doc ? canonicalToTiptap(doc) : null;
    if (!json) return unavailable;
    const baseline = readReviewDoc(editor.schema.nodeFromJSON(json));
    const before = new Set(baseline.blocks.map(keyOf));
    const changed = readReviewDoc(editor.state.doc).blocks.filter((block) => block.text.trim() && !before.has(keyOf(block)));
    if (!changed.length) return "Od zadnjeg slanja ništa niste mijenjali.";
    const at = editor.state.selection.from;
    const next = changed.findIndex((block) => block.pos + 1 > at);
    const index = next === -1 ? 0 : next;
    const block = changed[index]!;
    editor.chain().focus().setTextSelection(block.pos + 1).scrollIntoView().run();
    return `Promjena ${index + 1} od ${changed.length}`;
  } catch {
    return unavailable;
  }
}
