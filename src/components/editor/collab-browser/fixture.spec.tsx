import { Editor } from "@tiptap/core";

import { createCommitProtocol, decodeBase64, type FetchLike } from "@/client/evidence-ingest";
import type { VersionedDocument } from "@/domain/document";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { AtomicDexieJournal as JournalSix } from "../../../../packages/editor-core/e2e/atomic-dexie-journal.version-6";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256, revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../../../../packages/editor-core/src/document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../../../../packages/editor-core/src/document/forensics/evidence-replay-v2";
import type { EvidenceDomainKey } from "../../../../packages/editor-core/src/document/forensics/evidence-receipt-verifier";
import type { EvidenceSegment } from "../../../../packages/editor-core/src/document/forensics/evidence-segment-v2";
import { createBrowserAcademicReplayer } from "../../../../packages/editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { computeInThread, replayerFor } from "../../../../packages/editor-core/src/editor/evidence-compute";
import { V4_CORE_EXTENSIONS } from "../../../../packages/editor-core/src/editor/extensions-v4";
import { simultaneousPlugins } from "../../../../packages/editor-core/src/editor/foreign-steps";
import { canonicalToTiptapV4 } from "../../../../packages/editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../packages/editor-core/src/editor/schema";
import { verifyWorkOpening } from "../../../../packages/editor-core/src/serverSync/work-opening";
import { CollabSession } from "../collab-session";

/**
 * IP-5: a work several people write, over the browser's own IndexedDB. The spec keeps the server's record and signs the
 * receipts; this page asks for them, replays the record as the open route would, and writes through the session.
 * `?writer` names the journal, `?version` the format, `?old` opens it with the app before the new tables. Invented text only.
 */
type State = { documentId: string; evidenceDomainId: string; key: EvidenceDomainKey; submitted: boolean; stored: { revision: number; segment: string; hash: string }[] };

const query = new URLSearchParams(location.search);
const version = query.get("version") === "4" ? 4 : 5;
const scope = (query.get("writer") ?? "a").repeat(64).slice(0, 64);
const zero = version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4();
const zeroHash = version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256;

const state = async (): Promise<State> => {
  const answer = await fetch("/__work/state");
  if (!answer.ok) throw new Error("no answer");
  return answer.json() as Promise<State>;
};
const segmentsOf = ({ stored }: State) => stored.map(({ revision, segment }) => ({ revision, segment: decodeBase64(segment)! }));

async function opening() {
  const now = await state();
  const segments = segmentsOf(now).map(({ segment }) => JSON.parse(new TextDecoder().decode(segment)) as EvidenceSegment);
  const replayed = await replayEvidenceSegmentsV2(zero as never, segments, createBrowserAcademicReplayer(version));
  if (!replayed.ok) throw new Error(`the record does not replay: ${replayed.reason}`);
  const document = new TextEncoder().encode(replayed.canonicalDocument);
  return {
    documentId: now.documentId, currentRevision: now.stored.length, documentHash: await sha256(document), headSegmentHash: now.stored.at(-1)?.hash ?? null,
    lastSequenceTo: segments.at(-1)?.sequenceTo ?? 0, document, evidenceProfileId: "profil-izmisljeni", evidenceDomainId: now.evidenceDomainId,
    receiptKeys: [now.key], submitted: now.submitted, schemaVersion: version, revisionZeroHash: zeroHash,
  } as const;
}

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
const show = (name: string, value: string) => { document.body.dataset[name] = value; };

async function old() {
  const work = await opening();
  const journal = new JournalSix(scope);
  const verified = (await verifyWorkOpening(work.documentId, work, { documentId: work.documentId, sha256: zeroHash }))!;
  await journal.startEvidence(work.documentId, work, new Date().toISOString(), verified);
  show("state", (await journal.readEvidence(work.documentId, verified)).meta!.state);
}

async function write() {
  const { documentId } = await state().catch(() => ({ documentId: localStorage.getItem("documentId")! }));
  localStorage.setItem("documentId", documentId);
  const journal = new AtomicDexieJournal(scope);
  const session = new CollabSession({
    journal, documentId, schemaVersion: version,
    open: async () => { try { return { status: "opened", work: await opening() }; } catch { return { status: "unavailable" }; } },
    segmentsAfter: async (revision) => ({ status: "read", segments: segmentsOf(await state()).filter((row) => row.revision > revision) }),
    createRunner: (work, verified, drain) => createDrainRunner<QueuedTransaction>({
      journal: drain, transport: createEvidenceTransport(((_url, init) => fetch("/__work/commit", init)) as FetchLike, createCommitProtocol(), verified),
      verifyFor: evidenceVerifierFor(work), now: () => Date.now(), jitter: Math.random,
    }),
    network: {
      online: () => navigator.onLine,
      onOnline: (listener) => { addEventListener("online", listener); return () => removeEventListener("online", listener); },
      onOffline: (listener) => { addEventListener("offline", listener); return () => removeEventListener("offline", listener); },
    },
    compute: computeInThread(replayerFor(version)),
  });
  const tell = () => {
    const now = session.snapshot();
    show("state", now.state);
    show("kept", String(now.failure === null && !["EDITING", "SAVING_LOCAL"].includes(now.state)));
    show("failure", now.failure ?? "");
  };
  session.subscribe(tell);
  const loaded = await session.load();
  show("load", loaded.kind);
  if (loaded.kind !== "ready") return;
  const editor = new Editor({
    element: document.getElementById("root")!, enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(loaded.document as VersionedDocument as never) as object,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Tekst rada" } },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: simultaneousPlugins(editor.extensionManager.plugins, crypto.randomUUID()) }));
  editor.on("transaction", ({ transaction, appendedTransactions }) => { session.record([transaction, ...appendedTransactions]); });
  await session.attach(editor);
  tell();
  Object.assign(window, {
    __send: () => session.propose(), __pull: () => session.pull(),
    __returned: async () => (await journal.readReturned(documentId)).flatMap((copy) => copy.returned.map(({ text }) => text)),
  });
  show("ready", "true");
}

void (query.has("old") ? old() : write()).catch((error: unknown) => { show("error", String(error)); });
