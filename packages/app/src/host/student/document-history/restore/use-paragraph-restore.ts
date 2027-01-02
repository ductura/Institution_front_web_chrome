"use client";

import { useMemo } from "react";

import { createApi } from "../../../../../../../src/client/api.ts";
import { createOriginSegmentsPort } from "../../../../../../../src/client/origin-segments.ts";
import { readTimeMachineVersion } from "../../../../../../../src/client/time-machine.ts";
import { useLocalEditorIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";

import { restorableDocument } from "./client-port";
import { insertParagraph, missingParagraphs, type MissingParagraph, type StoredVersion } from "./paragraph";

export type ParagraphRestoring = {
  read(revision: number): Promise<readonly MissingParagraph[] | null>;
  /** The undo of the insert, or null when the paragraph was not put back. */
  restore(revision: number, paragraphId: string): (() => boolean) | null;
};

export function paragraphRestoring(documentId: string, editor: () => Parameters<typeof insertParagraph>[0] | null,
  call = createApi()): ParagraphRestoring {
  const versions = new Map<number, StoredVersion>();
  return {
    async read(revision) {
      const read = await readTimeMachineVersion(documentId, revision, call);
      const document = read.kind === "ready" && read.revision === revision ? restorableDocument(read.document) : null;
      const origins = document === null ? null : await createOriginSegmentsPort(call).stored(documentId, revision);
      const open = editor();
      // Without an answer about the origins nothing is offered, as for a whole version.
      if (document === null || open === null || origins?.kind !== "ready" ||
          (origins.revision !== null && origins.revision !== revision)) return null;
      const version = { document, origins: origins.revision === null ? [] : origins.segments };
      versions.set(revision, version);
      return missingParagraphs(open, version);
    },
    restore(revision, paragraphId) {
      const open = editor();
      const version = versions.get(revision);
      if (open === null || version === undefined) return null;
      return insertParagraph(open, version, revision, paragraphId);
    },
  };
}

/**
 * R-205: the change is signed with no observed source; once its receipt is verified the server records which version the
 * paragraph came from, and the replay then says "vraćeno". Undefined without an open editor and while the student
 * is signed out.
 */
export function useParagraphRestore(documentId: string): ParagraphRestoring | undefined {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  return useMemo(() => (signedOut || editor === null ? undefined
    : paragraphRestoring(documentId, () => (editor.isDestroyed ? null : editor))), [documentId, editor, signedOut]);
}
