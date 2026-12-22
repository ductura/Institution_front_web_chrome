// The selection belongs to the document displayed before the file chooser stole focus.
// Never replay a position against another document, even across a slow confirmation.
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node as PMNode, type Schema } from "@tiptap/pm/model";
import { Selection, type Transaction } from "@tiptap/pm/state";
import { asStudioImport, isEditorV5, storableDocumentV4, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "@/editor";
import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { studioBlockLabel } from "@/client/replay-record/studio-origin";
import { MAX_EVIDENCE_SEGMENT_BYTES } from "@/domain/forensics/evidence-chain-v2";
import type { StudioBlock } from "./studio-package";

type Option = { id: string; label: string; pos: number; split?: boolean };
export type StudioTarget = { doc: PMNode | null; options: Option[] };
type Attachment = { attachmentId: string; attachmentSha256: string };
type Receipt = { importId: string; packageHash: string; acceptedIds: readonly string[]; attachments: Readonly<Record<string, Attachment>> };
type Failure = { ok: false; message: string };
type Success = { ok: true; accepted: string[]; skipped: string[] };
type Result = Failure | Success;
export const STUDIO_PREFIX = "Iz Studija · ";
const changed = "Rad se promijenio. Ponovno odaberi mjesto uvoza.";
const invalid = "Uvoz nije moguće umetnuti u ovaj rad. Provjeri sadržaj i vrstu rada.";
const fail = (message: string): Failure => ({ ok: false, message });

function cursor(editor: Editor): Option {
  const pos = editor.state.selection.to;
  const point = editor.state.doc.resolve(pos);
  if (!point.depth) return { id: "cursor", label: "Na mjestu pokazivača", pos };
  const top = point.node(1);
  if (point.depth === 1 && top.type.name === "paragraph" && top.content.size > 0) {
    if (!point.parentOffset) return { id: "cursor", label: "Prije odlomka", pos: point.before(1) };
    if (point.parentOffset < top.content.size) {
      // ProseMirror positions count UTF-16 units. Do not cut a surrogate pair.
      const next = point.nodeAfter;
      const insidePair = next?.isText && /^[\uDC00-\uDFFF]/.test(next.text ?? "");
      const at = pos + (insidePair ? 1 : 0);
      if (at < point.end(1)) return { id: "cursor", label: "Na mjestu pokazivača", pos: at, split: true };
    }
  }
  // An image, a heading, a table or code must remain intact.
  return { id: "cursor", label: top.content.size === 0 && top.isTextblock ? "Prije praznog odlomka" : "Iza trenutačnog bloka",
    pos: top.content.size === 0 && top.isTextblock ? point.before(1) : point.after(1) };
}

export function captureStudioTarget(editor: Editor): StudioTarget {
  if (editor.isDestroyed || !editor.state?.doc) return { doc: null, options: [] };
  const doc = editor.state.doc;
  const options = [cursor(editor)];
  const stack: { level: number; option: Option }[] = [];
  doc.forEach((node, at) => {
    if (node.type.name !== "heading") return;
    const level = Number(node.attrs.level);
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop()!.option.pos = at;
    const title = node.textContent.trim().slice(0, 100) || "Bez naslova";
    const option = { id: "chapter-" + at, label: "Kraj poglavlja " + options.length + " · " + title, pos: doc.content.size };
    options.push(option);
    stack.push({ level, option });
  });
  options.push({ id: "end", label: "Kraj rada", pos: doc.content.size });
  return { doc, options };
}

function alreadyImported(doc: PMNode): Set<string> {
  const found = new Set<string>();
  doc.forEach((node) => {
    if (node.type.name !== "paragraph" || node.childCount !== 1) return;
    const run = node.firstChild;
    if (!run?.isText || !run.text?.startsWith(STUDIO_PREFIX) || !run.marks.some((m) => m.type.name === "imported")) return;
    const label = studioBlockLabel(node.toJSON());
    if (label) found.add(label.blockId);
  });
  return found;
}

function render(schema: Schema, block: StudioBlock, receipt?: Receipt): PMNode[] {
  const mark = schema.mark("imported");
  const content = (s: string) => s ? [schema.text(s, [mark])] : [];
  const label = STUDIO_PREFIX + new Date(block.exportedAt).toISOString() + " · " + block.id;
  const marker = schema.node("paragraph", null, content(label));
  if (studioBlockLabel(marker.toJSON())?.blockId !== block.id) throw new Error("Invalid source label");
  const nodes = [marker];
  if (block.kind === "text") {
    const { paragraphs } = block.data as { paragraphs: { text: string; style: string }[] };
    for (const p of paragraphs) {
      // List items and quotes stay paragraphs: the server refuses evidence with any other text block (evidence/studio-links.ts).
      const heading = /^h[123]$/.test(p.style);
      const paragraph = schema.node(heading ? "heading" : "paragraph", heading ? { level: Number(p.style[1]) } : null, content(p.text));
      // User content must never introduce an additional receipt marker.
      if (p.text.startsWith(STUDIO_PREFIX) && studioBlockLabel(paragraph.toJSON())) throw new Error("Ambiguous source label");
      nodes.push(paragraph);
    }
  } else if (block.kind === "code") {
    const { files } = block.data as { files: { name: string; body: string }[] };
    for (const file of files) {
      nodes.push(schema.node("codeBlock", { caption: file.name }, content(file.body)));
    }
  } else {
    // Preflight checks the actual sheet schema without uploading any bytes.
    // The committed document must carry a server attachment, never a data URL.
    const ref = receipt?.attachments[block.id];
    if (receipt && (!ref?.attachmentId || !ref.attachmentSha256)) throw new Error("Missing attachment");
    nodes.push(schema.node("image", {
      widthPercent: 100, align: "center", landscape: false, title: block.title, source: "Ductura Studio",
      ...(ref ? { attachmentId: ref.attachmentId, attachmentSha256: ref.attachmentSha256 } : {}),
    }));
  }
  if (nodes.length <= 1) throw new Error("Empty block");
  return nodes;
}

function plan(editor: Editor, target: StudioTarget, optionId: string, blocks: readonly StudioBlock[], receipt?: Receipt):
  Failure | (Success & { tr?: Transaction }) {
  if (editor.isDestroyed || !editor.isEditable || !target.doc || target.doc !== editor.state.doc) return fail(changed);
  const option = target.options.find((item) => item.id === optionId);
  if (!option || !blocks.length || !editor.schema.marks.imported) return fail(invalid);
  try {
    const known = alreadyImported(target.doc);
    const accepted: string[] = [], skipped: string[] = [];
    const nodes: PMNode[] = [];
    if (receipt && (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(receipt.importId)
      || !/^[0-9a-f]{64}$/.test(receipt.packageHash))) return fail(invalid);
    const confirmed = receipt && new Set(receipt.acceptedIds);
    for (const block of blocks) {
      if (confirmed && !confirmed.has(block.id)) return fail(invalid);
      if (known.has(block.id)) { skipped.push(block.id); continue; }
      known.add(block.id);
      accepted.push(block.id);
      nodes.push(...render(editor.schema, block, receipt));
    }
    if (!nodes.length) return { ok: true, accepted, skipped };
    // A changed target may already contain part of the confirmed selection.
    // Never bind only a subset of a receipt to an insertion.
    if (receipt && (accepted.length !== receipt.acceptedIds.length || skipped.length)) return fail(changed);
    const tr = editor.state.tr;
    if (option.split) tr.split(option.pos);
    const at = option.pos + (option.split ? 1 : 0);
    const previous = tr.doc.resolve(at).nodeBefore;
    if (!previous) tr.insert(at, nodes);
    else {
      // v4 rejects closed mixed block slices after a block. A split of the preceding
      // text block is canonical; a visual last block needs a text landing point.
      if (!nodes.at(-1)!.isTextblock) nodes.push(editor.schema.node("paragraph"));
      // An atom has no open end. Splitting a noninitial empty block would
      // instead lift its opening boundary into the preceding block. In those
      // two cases use a native temporary v4 boundary inside the transaction.
      // The space prevents empty-block lifting. Remove it before dispatch.
      const canSplit = previous.isTextblock && (previous.content.size > 0 || at === previous.nodeSize);
      const anchor = canSplit ? previous : editor.schema.node("codeBlock", null, [editor.schema.text(" ")]);
      if (anchor !== previous) tr.insert(at, anchor);
      const boundary = at - 1 + (anchor !== previous ? anchor.nodeSize : 0);
      tr.replace(boundary, boundary, new Slice(Fragment.from([anchor.copy(), ...nodes]), 1, 1));
      if (anchor !== previous) tr.delete(at, at + anchor.nodeSize);
    }
    // Reserve room for the event header and the identity plugin's per-node
    // attribute steps. A single import must fit in one evidence segment.
    const bytes = new TextEncoder().encode(JSON.stringify(tr.steps.map((s) => s.toJSON()))).length;
    if (bytes + 4096 + nodes.length * 164 > MAX_EVIDENCE_SEGMENT_BYTES) {
      return fail("Za jedan uvoz odaberi manje sadržaja pa preostali dio uvezi zasebno.");
    }
    tr.doc.check();
    const projected = isEditorV5(editor) ? tiptapToCanonicalV5(tr.doc.toJSON()) : tiptapToCanonicalV4(tr.doc.toJSON());
    if (!projected.ok || storableDocumentV4(projected.doc) !== projected.doc) return fail(invalid);
    const end = at + nodes.reduce((length, node) => length + node.nodeSize, 0);
    tr.setSelection(Selection.near(tr.doc.resolve(end))).scrollIntoView();
    return { ok: true, accepted, skipped, tr };
  } catch {
    return fail(invalid);
  }
}

export function preflightStudio(editor: Editor, target: StudioTarget, optionId: string, blocks: readonly StudioBlock[]): Result {
  const result = plan(editor, target, optionId, blocks);
  return result.ok ? { ok: true, accepted: result.accepted, skipped: result.skipped } : result;
}

export function insertStudio(editor: Editor, target: StudioTarget, optionId: string, blocks: readonly StudioBlock[], receipt: Receipt): Result {
  const result = plan(editor, target, optionId, blocks, receipt);
  if (!result.ok) return result;
  const { tr, accepted, skipped } = result;
  if (tr) {
    asStudioImport(tr, { importId: receipt.importId, importManifestSha256: receipt.packageHash });
    editor.view.dispatch(asAppChange(closeHistory(tr), "imported_file"));
    if (editor.state.doc === target.doc) return fail(invalid);
    // Keep an immediately following keystroke out of the import's undo group.
    editor.view.dispatch(closeHistory(editor.state.tr));
  }
  return { ok: true, accepted, skipped };
}
