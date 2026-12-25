"use client";

// PIL-D7-OBNOVA: the open editor as the restore port needs it. The restored text enters the sheet the
// way a change of the author does (one editor command, `onUpdate`), so LocalDocument's saver journals
// it, the evidence session records it and the drain sends it to evidence.commit.post; nothing here
// sends a request. The isolated edit keeps the receipt bound to this restore's exact segment.
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useLayoutEffect, useRef, useState } from "react";

import {
  useLocalDocumentId, useLocalEditor, useLocalIsolatedEditIfAny, useLocalSignedOut, useLocalUnconfirmed,
} from "@/components/editor/LocalDocument";
import { asAppChange, asRestore, canonicalTextBlocks } from "@/components/editor/origin/origin-tracker";
import type { OriginSegment } from "@/client/origin-segments";
import type { SheetDocument } from "@/components/editor/evidence-session";
import type { IsolatedEdit } from "@/components/editor/isolated-edit";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { isEditorV5, replaceWithStoredDocument, replaceWithStoredDocumentV3, replaceWithStoredDocumentV4 } from "@/editor";

import type { RestoreApplication, RestoreEditor } from "./client-port";

type Now = {
  documentId: string; signedOut: boolean; unconfirmed: () => boolean; edits: () => number; editable: () => boolean; isolated: IsolatedEdit | null;
};

/**
 * One replacement of the whole sheet with the restored document, emitted as an update, so the editor's
 * `onUpdate` and `transaction` listeners take it like typing: journal, evidence recorder, drain.
 * evidence-path.test.ts runs this very function against a real editor and EvidenceSession.
 * `origins`: the ranges the server keeps for the restored revision (ORIG-VRACANJE-WEB); the restored text takes
 * them, and with none it is `unknown_input` (origin-tracker `asRestore`).
 */
export function restoredDocumentTransaction(editor: Editor, document: SheetDocument, origins: readonly OriginSegment[]): Transaction | null {
  const version = isEditorV5(editor) ? 5 : "cover" in editor.state.doc.attrs ? 4 : editor.schema.nodes.crossReference ? 3
    : "sources" in editor.state.doc.attrs ? 2 : 1;
  if (version !== document.schemaVersion) return null;
  // A saved version keeps its exact ids, sources and cover. Unlike an initial load, this replacement
  // is a new, undoable edit and emits the update that the ordinary save/evidence path needs.
  let transaction: Transaction | null = null;
  const view = {
    state: editor.state,
    dispatch: (tr: Transaction) => { transaction = asRestore(asAppChange(tr), { blocks: canonicalTextBlocks(document), segments: origins }); },
  };
  if (document.schemaVersion === 4 || document.schemaVersion === 5) replaceWithStoredDocumentV4(view, document, { asEdit: true });
  else if (document.schemaVersion === 3) replaceWithStoredDocumentV3(view, document, { asEdit: true });
  else replaceWithStoredDocument(view, document, { asEdit: true });
  return transaction;
}

export function applyRestoredDocument(editor: Editor, document: SheetDocument, origins: readonly OriginSegment[] = []): boolean {
  if (!editor.isEditable) return false;
  const transaction = restoredDocumentTransaction(editor, document, origins);
  if (transaction === null) return false;
  editor.view.dispatch(transaction);
  return true;
}

export function useRestoreEditor(): RestoreEditor {
  const editor = useLocalEditor();
  const documentId = useLocalDocumentId();
  const isolated = useLocalIsolatedEditIfAny();
  const signedOut = useLocalSignedOut();
  const { now, edits } = useLocalUnconfirmed();
  const latest = useRef<Now>({ documentId, signedOut, unconfirmed: now, edits, editable: () => false, isolated });
  useLayoutEffect(() => {
    latest.current = {
      documentId,
      signedOut,
      unconfirmed: now,
      edits,
      editable: () => editor !== null && !editor.isDestroyed && editor.isEditable,
      isolated,
    };
  });
  const [port] = useState<RestoreEditor>(() => ({
    documentId: () => latest.current.documentId,
    signedOut: () => latest.current.signedOut,
    writable: () => !latest.current.signedOut && latest.current.editable(),
    unconfirmed: () => latest.current.unconfirmed(),
    edits: () => latest.current.edits(),
    isolate: (document, baseRevision, count, fromRevision, origins) => {
      const run = latest.current.isolated;
      if (run === null) return Promise.resolve({ kind: "unavailable", applied: false });
      return run.run<RestoreApplication>(async (context) => {
        if (context.before.revision !== baseRevision || latest.current.edits() !== count) {
          return { kind: "stale", currentRevision: context.before.revision };
        }
        if (!context.current() || context.before.document.schemaVersion !== document.schemaVersion) return { kind: "unavailable" };
        if (canonicalizeJcs(context.before.document) === canonicalizeJcs(document)) return { kind: "unchanged" };
        const transaction = restoredDocumentTransaction(context.editor, document, origins);
        const projected = transaction === null ? null : context.project(transaction);
        if (!transaction || !projected || canonicalizeJcs(projected) !== canonicalizeJcs(document) || !context.apply(transaction)) {
          return { kind: "unavailable" };
        }
        return { kind: "applied", current: context.current };
      }, { publishBefore: false, restoreFromRevision: fromRevision });
    },
  }));
  return port;
}
