"use client";

import { startTransition, useEffect, useState } from "react";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { ReviewPlaces } from "../../../../../../src/components/editor/citations/ReviewPlaces.tsx";
import { reviewPlaces } from "../../../../../../src/components/editor/citations/review-places.ts";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useSelectedWords } from "../../../../../../src/components/editor/StatusLength.tsx";
import { beforeSubmission, useDeclarationGate } from "../../../../../../src/components/editor/submission-rehearsal/declaration-gate.ts";
import { createApi } from "../../../../../../src/client/api.ts";
import { readProofRequests, selectedLabel, supplementsFrom, uncitedSources, type ProofsRead, type Supplements } from "./status-model.ts";
import { PageStatus, ZoomStatus } from "./PageZoomStatus.tsx";
import { statusHostHr as t } from "./messages.hr.ts";
import { trailingDebounce } from "../trailing-debounce.ts";

/**
 * The provider's editor, or null outside a LocalDocumentProvider. The top bar is drawn before the work
 * opens (outside the provider) and again inside it; useLocalEditor throws outside, after the same one
 * context read in both cases, so the order of hooks does not change.
 */
function useEditorIfOpen() {
  try {
    return useLocalEditor();
  } catch {
    return null;
  }
}

/**
 * What `select` reads from the open editor's document, read again after every change of the text and kept while
 * `same` finds it equal; null without an editor. The hook does not hold the document itself: it is called by the
 * work's surface, and a new document per letter drew the whole editor again after each one (Daniel 7. 12.).
 */
function useDocumentValue<T>(select: (doc: Node) => T, same: (a: T, b: T) => boolean): T | null {
  const editor = useEditorIfOpen();
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return setValue(null);
    const read = () => {
      if (editor.isDestroyed) return setValue(null);
      const next = select(editor.state.doc);
      // A transition: the read runs inside the browser's input event, where React would draw the bar before the letter.
      startTransition(() => setValue((old) => (old !== null && same(old, next) ? old : next)));
    };
    // The read walks the whole document: after the first change it runs once per pause, not per key.
    const settled = trailingDebounce(read);
    const changed = ({ transaction }: { transaction: Transaction }) => { if (transaction.docChanged) settled.run(); };
    read();
    editor.on("transaction", changed);
    return () => { editor.off("transaction", changed); settled.cancel(); };
    // select and same are module-level functions at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  return value;
}

const reviewCount = (doc: Node) => reviewPlaces(doc).length;
const sameNumber = (a: number, b: number) => a === b;
const sameCounts = (a: { total: number; uncited: number }, b: { total: number; uncited: number }) =>
  a.total === b.total && a.uncited === b.uncited;

/** "n za provjeru" / "ništa za provjeru" and then "označeno: n riječi" (the prototype's order) at the end of the status bar (prototype app.js). */
export function StatusExtras() {
  const editor = useLocalEditor();
  const places = useDocumentValue(reviewCount, sameNumber);
  const selected = selectedLabel(useSelectedWords());
  if (places === null) return null;
  return <>
    {places === 0 ? <span>{t.noHoles}</span> : <ReviewPlaces editor={editor} />}
    {selected && <span>{selected}</span>}
    <PageStatus />
    <ZoomStatus />
  </>;
}

/** The rehearsal's extra rows, read from the open document. */
export function useRehearsalSupplements(): Supplements {
  return supplementsFrom(useDocumentValue(uncitedSources, sameCounts));
}

/** The mentor's requests for proofs of this assignment, read once per mount. */
function useProofRequests(assignmentId: string): ProofsRead {
  const [proofs, setProofs] = useState<ProofsRead>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    void readProofRequests(createApi(), assignmentId).then((read) => { if (live) setProofs(read); });
    return () => { live = false; };
  }, [assignmentId]);
  return proofs;
}

/**
 * WEB-NUZ-PREDAJA-1 (P-16): the rehearsal's rows of one assignment, from the text and the server: the
 * mentor's proofs and the faculty's declaration form instead of a lasting "unavailable". The page passes
 * the hook it returns as `useSupplements`, once per mount, so the hook never changes under React.
 */
export function rehearsalSupplementsFor(assignmentId: string): () => Supplements {
  return function useAssignmentSupplements() {
    const read = useDocumentValue(uncitedSources, sameCounts);
    const { gate } = useDeclarationGate(assignmentId);
    const proofs = useProofRequests(assignmentId);
    return supplementsFrom(read, { gate, proofs });
  };
}

/**
 * WEB-NUZ-PREDAJA-1 (P-17): how many things are left before the submission, beside "Predaja rada" in the
 * top bar: the rehearsal's own "Što još fali" (the declaration from the server, the places left in the
 * text). Null while the text is not open, so the bar claims nothing.
 */
export function beforeSubmissionFor(assignmentId: string): () => number | null {
  return function useBeforeSubmissionCount() {
    const places = useDocumentValue(reviewCount, sameNumber);
    const { gate } = useDeclarationGate(assignmentId);
    if (places === null || gate.kind === "loading") return null;
    return beforeSubmission(gate, places).count;
  };
}
