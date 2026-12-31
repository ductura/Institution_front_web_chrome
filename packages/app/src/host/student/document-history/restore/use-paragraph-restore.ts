"use client";

import { useMemo } from "react";

import { createApi } from "../../../../../../../src/client/api.ts";
import { createOriginSegmentsPort } from "../../../../../../../src/client/origin-segments.ts";
import { readTimeMachineVersion } from "../../../../../../../src/client/time-machine.ts";
import { useLocalEditorIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";

import { restorableDocument } from "./client-port";
import { insertParagraph, missingParagraphs, type MissingParagraph, type StoredVersion } from "./paragraph";

/** Marks in the writing record that a paragraph of `fromRevision` was put back. */
export type ParagraphLabel = (documentId: string, fromRevision: number, paragraphId: string) => Promise<void>;

export type ParagraphRestoring = {
  read(revision: number): Promise<readonly MissingParagraph[] | null>;
  /** The undo of the insert, or null when the paragraph was not put back. */
  restore(revision: number, paragraphId: string): (() => boolean) | null;
};

export function paragraphRestoring(documentId: string, editor: () => Parameters<typeof insertParagraph>[0] | null,
  label: ParagraphLabel, call = createApi()): ParagraphRestoring {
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
      const undo = insertParagraph(open, version, paragraphId);
      if (undo !== null) void label(documentId, revision, paragraphId);
      return undo;
    },
  };
}

/** Without a label the record could not explain the change, so there is nothing to offer (undefined). */
export function useParagraphRestore(documentId: string, label: ParagraphLabel | null): ParagraphRestoring | undefined {
  const editor = useLocalEditorIfAny();
  const signedOut = useLocalSignedOutIfAny();
  return useMemo(() => (label === null || signedOut ? undefined
    : paragraphRestoring(documentId, () => (editor === null || editor.isDestroyed ? null : editor), label)), [documentId, editor, label, signedOut]);
}
