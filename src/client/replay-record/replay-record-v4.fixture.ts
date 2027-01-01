import { getSchema, type PmNode, type Schema, EditorState, type Transaction } from "../../../packages/editor-core/src/editor/replay-state.fixture";

import { REVISION_ZERO_V4_JCS, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../../../packages/editor-core/src/document/document/revision-zero";
import { EvidenceRecorder, changeOf, type StudioImportBinding, type AiTransferBinding } from "../../../packages/editor-core/src/editor/capture";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../packages/editor-core/src/editor/schema";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import type { EvidenceSource } from "@/domain/forensics/evidence-segment-v2";

/**
 * Synthetic replay records of a work of document v4: invented ids and filler
 * text, no real work or person. Each segment is written by the editor's own
 * recorder of v4, exactly as the new editor's capture writes it, so its steps
 * are `ductus-edit-steps-v4` and its first document is the v4 revision 0.
 */

export const V4_DOCUMENT_ID = "rad-izmisljeni-v4";

export const v4Schema: Schema = getSchema(createEditorExtensionsV4());
export const v4Start: PmNode = v4Schema.nodeFromJSON(canonicalToTiptapV4(revisionZeroDocumentV4()));
export const V4_START_JCS = REVISION_ZERO_V4_JCS;
/** The same record written in a work of document v5 (`version: 5`), from the v5 revision 0. */
export const v5Schema: Schema = getSchema(createEditorExtensionsV5());
const v5Start: PmNode = v5Schema.nodeFromJSON(canonicalToTiptapV5(revisionZeroDocumentV5()));

/** One event: the transaction made from the document as it stands. */
export type V4Edit = (state: EditorState) => Transaction;
export type V4RecordedEdit = V4Edit | { source: EvidenceSource; edit: V4Edit; studioImport?: StudioImportBinding; aiTransfer?: AiTransferBinding };

const BASE = Date.parse("2026-12-09T10:00:00.000Z");

/** Where and when a segment was written: the device's own clock and the writing session it belongs to. */
export type V4Writing = { at: string; sessionId: string };

/** A record of one segment per entry of `plans`: events a second apart, segments a minute apart unless `writing` or `startsAt` names their start. */
export async function buildRecordV4(plans: V4RecordedEdit[][], options: { documentId?: string; version?: 4 | 5; writing?: readonly V4Writing[]; startsAt?: readonly string[] } = {}) {
  const version = options.version ?? 4;
  let state = EditorState.create(version === 5 ? { schema: v5Schema, doc: v5Start } : { schema: v4Schema, doc: v4Start });
  const segments: string[] = [];
  const hashes: string[] = [];
  const ends: PmNode[] = [];
  let sequence = 1;
  let at = BASE;
  for (const [index, events] of plans.entries()) {
    const start = options.startsAt?.[index];
    if (start !== undefined) at = Date.parse(start);
    // Each segment from its own recorder, so its events are exactly these.
    const recorder = new EvidenceRecorder(undefined, version);
    const writing = options.writing?.[index];
    if (writing !== undefined) at = Date.parse(writing.at);
    for (const event of events) {
      const { edit, source, studioImport, aiTransfer } = typeof event === "function" ? { edit: event, source: "editor" as const, studioImport: undefined, aiTransfer: undefined } : event;
      const tr = edit(state);
      state = state.apply(tr);
      recorder.record({ ...changeOf([tr], source, at), ...(studioImport && { studioImport }), ...(aiTransfer && { aiTransfer }) });
      at += 1_000;
      recorder.close();
    }
    const built = await recorder.takeSegment({
      documentId: options.documentId ?? V4_DOCUMENT_ID,
      sessionId: writing?.sessionId ?? "sesija-izmisljena-v4",
      segmentId: `segment-v4-${index + 1}`,
      evidenceProfileId: "standard-v1",
      sequenceFrom: sequence,
      predecessorSegmentHash: hashes.at(-1) ?? null,
    });
    if (built === null || recorder.pendingEvents !== 0) throw new Error("fixture: one segment per plan");
    sequence = built.segment.sequenceTo + 1;
    at += 60_000;
    const text = new TextDecoder().decode(built.bytes);
    segments.push(text);
    hashes.push(await sha256WebCrypto(text));
    ends.push(state.doc);
  }
  return { segments, hashes, ends, head: hashes.length ? { segmentHash: hashes.at(-1)!, segmentCount: hashes.length } : null };
}

export const typeAtV4 = (pos: number, value: string): V4Edit => (state) => state.tr.insertText(value, pos);

/** A second paragraph after the first, as one event, with its own invented id as the editor gives it. */
export const V4_SECOND_NODE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
export const splitAtV4 = (pos: number): V4Edit => (state) =>
  state.tr.split(pos, 1, [{ type: v4Schema.nodes.paragraph!, attrs: { nodeId: V4_SECOND_NODE_ID } }]);
