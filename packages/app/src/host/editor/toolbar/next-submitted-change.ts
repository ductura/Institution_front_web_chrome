import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Selection } from "@tiptap/pm/state";
import { readTimeMachineVersion, readTimeMachineVersions } from "@/client/time-machine";
import { CITATION_MARK, readReviewDoc } from "@/components/editor/review/model";
import { savedJson } from "../../shared/work-paper/saved-work";
import { versionText } from "../../student/time-machine/model";
import { ONLY_CHAPTER_KEY } from "../left/only-chapter";
import { workHistoryHr } from "../work-history/messages.hr";
import { historyRows } from "../work-history/work-history";
import { submittedChangeJump } from "./submitted-change-highlight";
import { sourceIdsOn } from "@/domain/citation/cited-on";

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

/** Every word of one block: the review model has no text for numbered items, code, boxes and tables, and leaves out footnotes and what
 *  a citation cites, so a change in any of them would pass as "nothing changed". */
function wordsOf(node: PmNode, sources: readonly unknown[]): string {
  const cited = new Set<unknown>(sourceIdsOn(node));
  node.descendants((child) => { for (const id of sourceIdsOn(child)) cited.add(id); });
  // The atoms keep their words in attributes: the caption and the source line stand around the cells.
  const { title, source, tex, caption } = node.attrs as Record<string, unknown>;
  const read = versionText(JSON.stringify({
    nodes: [{ ...node.attrs, ...node.toJSON() }],
    sources: sources.filter((one) => cited.has((one as { id?: unknown } | null)?.id)),
  }));
  const own = read.kind === "ready" ? read.blocks.map((block) => block.text) : [];
  return [title, caption, ...own, tex, source].filter((text) => typeof text === "string" && text.trim()).join("\n");
}

function readTexts(doc: PmNode): Doc {
  const review = readReviewDoc(doc);
  const sources: readonly unknown[] = Array.isArray(doc.attrs.sources) ? doc.attrs.sources : [];
  return { ...review, blocks: review.blocks.map((block) => ({ ...block, text: wordsOf(doc.nodeAt(block.pos)!, sources) })) };
}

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

type Notice = Extract<SubmittedChanges, { kind: "notice" }>;
const UNAVAILABLE = "Prethodno slanje nije dostupno za usporedbu.";

/** The latest submitted version as a document in this editor's schema, or why there is none to compare with. */
export async function readSubmittedBaseline(editor: Editor, documentId: string): Promise<
  Notice | { readonly kind: "ready"; readonly doc: PmNode; readonly label: string } | null
> {
  const unavailable: Notice = { kind: "notice", message: UNAVAILABLE };
  const versions = await readTimeMachineVersions(documentId);
  if (versions.kind !== "ready") return versions.kind === "signedOut" ? { kind: "notice", message: workHistoryHr.signedOut } : unavailable;
  const latest = versions.versions.filter((version) => version.kind === "submission")
    .reduce<number>((revision, version) => Math.max(revision, version.revision), 0);
  // The list is one page, newest first: a submission older than that page is not a missing one.
  if (!latest && versions.more) return unavailable;
  if (!latest) return { kind: "notice", message: "Rad još nije slan mentoru, pa nema s čim usporediti.", unsent: true };
  const saved = await readTimeMachineVersion(documentId, latest);
  if (saved.kind !== "ready") return saved.kind === "signedOut" ? { kind: "notice", message: workHistoryHr.signedOut } : unavailable;
  if (editor.isDestroyed) return null;
  try {
    const json = savedJson(saved.document);
    if (!json) return unavailable;
    return {
      kind: "ready", doc: editor.schema.nodeFromJSON(json),
      label: historyRows(versions.versions, versions.more).find((row) => row.revision === latest)!.name,
    };
  } catch {
    return unavailable;
  }
}

export async function readSubmittedChanges(editor: Editor, documentId: string): Promise<SubmittedChanges | null> {
  const found = await readSubmittedBaseline(editor, documentId);
  if (!found || found.kind === "notice") return found;
  try {
    const baseline = readTexts(found.doc);
    const current = readTexts(editor.state.doc);
    const onlyIn = (blocks: readonly Block[], other: readonly Block[]) => {
      const keys = new Set(other.map(keyOf));
      return blocks.filter((block) => block.text.trim() && !keys.has(keyOf(block)));
    };
    return {
      kind: "ready", added: onlyIn(current.blocks, baseline.blocks), removed: onlyIn(baseline.blocks, current.blocks),
      label: found.label, changes: pairChanges(baseline, current),
    };
  } catch {
    return { kind: "notice", message: UNAVAILABLE };
  }
}

/** Where the selection stands once the block is shown: on a table or an image itself, otherwise at its first letter. */
const landingOf = (doc: PmNode, { pos }: Block) => (doc.nodeAt(pos)?.isAtom ? pos : Selection.near(doc.resolve(pos + 1)).from);

export function jumpToChangedBlock(editor: Editor, block: Block): void {
  if (editor.isDestroyed) return;
  const { doc } = editor.state;
  const found = readTexts(doc).blocks.find((current) =>
    block.id !== null ? block.id === current.id : block.pos === current.pos && keyOf(block) === keyOf(current),
  );
  if (!found) return;
  const at = landingOf(doc, found);
  const chain = submittedChangeJump(editor, found.pos);
  // Reveal the destination in the same selection-only transaction. A jump
  // inside the visible chapter must leave the student's filter in place.
  const hidden = ONLY_CHAPTER_KEY.getState(editor.state)?.set.find(found.pos, found.pos);
  if (hidden?.some((range) => found.pos < range.to)) chain.setMeta(ONLY_CHAPTER_KEY, { key: null });
  (at === found.pos ? chain.setNodeSelection(at) : chain.setTextSelection(at)).scrollIntoView().run();
}

export async function goToNextSubmittedChange(editor: Editor, documentId: string, direction: 1 | -1 = 1): Promise<string | null> {
  const changes = await readSubmittedChanges(editor, documentId);
  if (!changes) return null;
  if (changes.kind === "notice") return changes.message;
  if (!changes.added.length) return "Od zadnjeg slanja nema novih ili izmijenjenih odlomaka.";
  const from = editor.state.selection.from;
  // Forward: the first changed block after the caret; backward: the last one before it. Both wrap round.
  const places = changes.added.map((block) => landingOf(editor.state.doc, block));
  const next = direction === 1 ? places.findIndex((place) => place > from) : places.map((place) => place < from).lastIndexOf(true);
  const index = next === -1 ? (direction === 1 ? 0 : changes.added.length - 1) : next;
  jumpToChangedBlock(editor, changes.added[index]!);
  return `Promjena ${index + 1} od ${changes.added.length}`;
}
