// IP-5 tests: a tab that keeps what its author writes in a real journal, and one server for all of them. Invented text and ids only.
import { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import type { VersionedDocument } from "../document/document";
import type { EvidenceSegment } from "../document/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer, unmarkInlineAtoms } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { computeInThread, replayerFor } from "../editor/evidence-compute";
import { V4_CORE_EXTENSIONS } from "../editor/extensions-v4";
import { isForeign, simultaneousPlugins } from "../editor/foreign-steps";
import { canonicalToTiptapV4, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../editor/schema";
import type { ChangeOrigin } from "../editor/source";
import { UnsentChanges, type Shipment } from "../editor/unsent-changes";
import { verifyWorkOpening, type VerifiedWorkOpening } from "../serverSync/work-opening";
import { DOC, PROFILE, UTC, sha256 } from "../sync/runner/evidence-test-kit";
import type { EvidenceOpening } from "../sync/journal-types";
import type { AtomicDexieJournal } from "./atomic-dexie-journal";
import { UnsentKeeper, keptOf } from "./unsent-keeper";
import type { UnsentOpened, UnsentWrite } from "./unsent-rows";

export const NOON = Date.parse("2026-11-20T12:00:00.000Z");
export const zeroOf = (version: 4 | 5) => (version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) as unknown as JcsJsonValue;
const ZERO_HASH = { 4: REVISION_ZERO_V4_SHA256, 5: REVISION_ZERO_V5_SHA256 } as const;
const canonicalOf = (version: 4 | 5, doc: PmNode): VersionedDocument => {
  const out = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(unmarkInlineAtoms(doc).toJSON());
  if (!out.ok) throw new Error("no valid work");
  return out.doc as unknown as VersionedDocument;
};

export class WorkServer {
  readonly stored: { revision: number; segment: Uint8Array; hash: string }[] = [];
  private readonly keys = new Map<string, number>();
  constructor(readonly version: 4 | 5 = 5) {}
  commit(shipment: Pick<Shipment, "clientTransactionId" | "baseRevision" | "segment" | "segmentHash">): { status: "accepted"; revision: number } | { status: "stale_base" } {
    const known = this.keys.get(shipment.clientTransactionId);
    if (known !== undefined) return { status: "accepted", revision: known };
    if (shipment.baseRevision !== this.stored.length) return { status: "stale_base" };
    this.stored.push({ revision: this.stored.length + 1, segment: shipment.segment, hash: shipment.segmentHash });
    this.keys.set(shipment.clientTransactionId, this.stored.length);
    return { status: "accepted", revision: this.stored.length };
  }
  get segments(): EvidenceSegment[] {
    return this.stored.map(({ segment }) => JSON.parse(new TextDecoder().decode(segment)) as EvidenceSegment);
  }
  /** The answer of the open route, and the work it proves. */
  async opening(): Promise<{ opened: EvidenceOpening; work: VerifiedWorkOpening }> {
    const replayed = await replayEvidenceSegmentsV2(zeroOf(this.version), this.segments, createBrowserAcademicReplayer(this.version));
    if (!replayed.ok) throw new Error(`the record does not replay: ${replayed.reason}`);
    const document = new TextEncoder().encode(replayed.canonicalDocument);
    const last = this.segments.at(-1);
    const opened: EvidenceOpening = {
      documentId: DOC, currentRevision: this.stored.length, documentHash: sha256(document), headSegmentHash: this.stored.at(-1)?.hash ?? null,
      lastSequenceTo: last?.sequenceTo ?? 0, document, evidenceProfileId: PROFILE,
    };
    return { opened, work: (await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: ZERO_HASH[this.version] }))! };
  }
  /** How often `text` was put into the work. */
  async times(text: string): Promise<number> {
    const { opened } = await this.opening();
    return new TextDecoder().decode(opened.document).split(text).length - 1;
  }
}

let tabs = 0;
/** Opens the work as a tab does: the server's answer when nothing waits here, else what this device kept. */
export async function openTab(server: WorkServer, journal: AtomicDexieJournal, over: { write?: (write: () => Promise<unknown>) => Promise<unknown> } = {}) {
  const { version } = server;
  const { opened: answer, work } = await server.opening();
  await journal.startEvidence(DOC, answer, UTC, work).catch(() => undefined);
  const opened: UnsentOpened = await journal.openUnsent(DOC, UTC);
  const content = canonicalToTiptapV4(JSON.parse(new TextDecoder().decode(opened.base!)) as never) as object;
  const editor = new Editor({ element: null, enableCoreExtensions: V4_CORE_EXTENSIONS, content, extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4() });
  tabs += 1;
  const name = `kartica-${tabs}`;
  editor.view.updateState(editor.state.reconfigure({ plugins: simultaneousPlugins(editor.extensionManager.plugins, name) }));
  const { revision, head } = opened.work;
  let made = 0;
  const unsent = new UnsentChanges(editor, version, revision, { predecessorSegmentHash: head.segmentHash, sequenceFrom: head.lastSequenceTo + 1 },
    { documentId: DOC, sessionId: name, evidenceProfileId: PROFILE }, () => `${name}-${(made += 1)}`);
  const clock = { now: NOON };
  let origin: Partial<ChangeOrigin> = {};
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    if (!isForeign(transaction)) unsent.note([transaction, ...appendedTransactions], { source: "editor", at: clock.now, alone: false, ...origin });
  });
  const compute = computeInThread(replayerFor(version));
  const writes = { writeUnsent: (id: string, write: UnsentWrite, at: string) => {
    const go = () => journal.writeUnsent(id, write, at);
    return (over.write ? over.write(go) : go()) as ReturnType<typeof go>;
  } };
  const keeper = new UnsentKeeper({ journal: writes, changes: unsent, text: () => canonicalOf(version, editor.state.doc), digest: (doc) => compute.digest(doc.toJSON(), version), now: () => clock.now }, opened);
  unsent.restore(keptOf(opened));
  const edit = (change: (tr: Transaction) => Transaction, from: Partial<ChangeOrigin> = {}) => {
    origin = from;
    editor.view.dispatch(change(editor.state.tr));
    origin = {};
  };
  const keep = async (text = false) => { if (!(await keeper.save(text))) throw keeper.failed; };
  /** One round in the order of the plan: the shipment is kept before it leaves, the answer and what came right after. */
  const send = async (lost = false) => {
    const shipment = await unsent.next();
    if (shipment === null) return keep();
    await keep(true);
    const answer = server.commit(shipment);
    unsent.answered(shipment.clientTransactionId, lost ? { status: "transport_error" } : answer);
    await keep();
  };
  const pull = async () => {
    const result = await unsent.receive(server.stored);
    await keep();
    return result;
  };
  const settle = async () => {
    for (let round = 0; round < 60; round++) {
      if ((await pull()) === "refused") throw new Error("the sheet did not take the segments");
      if (!unsent.waiting) return;
      await send();
    }
    throw new Error("still waiting");
  };
  return {
    opened, editor, unsent, keeper, clock, edit, keep, send, pull, settle,
    type: (text: string, pos = 1, from?: Partial<ChangeOrigin>) => edit((tr) => tr.insertText(text, pos), from),
    text: () => editor.state.doc.textBetween(0, editor.state.doc.content.size, "|"),
    canonical: () => canonicalizeJcs(canonicalOf(version, editor.state.doc) as unknown as JcsJsonValue),
    /** The tab is gone at once: nothing more is written. */
    crash: () => { keeper.close(); editor.destroy(); },
  };
}
export type Tab = Awaited<ReturnType<typeof openTab>>;
