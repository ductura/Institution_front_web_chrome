"use client";

/**
 * The proofs panel on the editor page (WEB-1106): reads the sources and
 * citations of the open document and whether the student may write, and
 * wires the live routes of this work. Written with createElement, like
 * SidePanels, since it only passes props on.
 */

import { Details } from "@ductura/ui";
import { useEditorState } from "@tiptap/react";
import { createElement as h, Fragment, useMemo, type ReactNode } from "react";
import { cellOf, citedOn, type CellPlace } from "@/domain/citation/cited-on";

import { ProofRequests } from "../../../../../packages/app/src/host/editor/proof-requests/ProofRequests";
import { useLocalEditor, useLocalSignedOut } from "../../LocalDocument";
import { citationRange } from "../../citations/citation-document";
import { showCitation } from "../../citations/show-citation";
import { documentCitations, documentSources, type CitationPlace, type ProofSource } from "./proof-sources";
import { liveDeps } from "./proofs-deps";
import { proofsHr } from "./messages.hr";
import { SourceProofsPanel } from "./SourceProofsPanel";
import { lazyPart } from "../../../../../packages/app/src/host/lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const StudentBibliographyHost = lazyPart(() => import("../../../../../packages/app/src/host/editor/bibliography/student/StudentBibliographyHost").then((m) => m.StudentBibliographyHost), undefined, true);

type Read = { sources: ProofSource[]; citations: CitationPlace[]; editable: boolean; canInsert: boolean; key: string };
const EMPTY: Read = { sources: [], citations: [], editable: false, canInsert: false, key: "" };

/** `bibliography` false: the host mounts its own "Stanje literature" card (with the course), so it is not drawn twice. */
/** `children`: the Izvori list of the page; the requests and each source's proofs are then drawn inside it, as the prototype. */
export function EditorSourceProofs({ assignmentId, documentId, bibliography = true, children }: { assignmentId: string; documentId: string; bibliography?: boolean; children?: ReactNode }) {
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const read = useEditorState({
    editor,
    selector: ({ editor: e }): Read => {
      if (e === null || e.isDestroyed) return EMPTY;
      const doc = e.state.doc;
      const sources = documentSources({ attrs: doc.attrs as Record<string, unknown> });
      const citations: CitationPlace[] = [];
      doc.descendants((node) => {
        citations.push(...documentCitations({ type: node.type.name, attrs: node.attrs as Record<string, unknown> }));
      });
      const canInsert = e.isEditable && citationRange(e.state) !== null;
      return { sources, citations, editable: e.isEditable, canInsert, key: JSON.stringify([sources, citations, e.isEditable, canInsert]) };
    },
    equalityFn: (a, b) => a?.key === b?.key,
  }) ?? EMPTY;
  const deps = useMemo(() => liveDeps(assignmentId), [assignmentId]);
  // The proofs and private notes belong to this session only.
  // ED-CIJELI (C-40): the first citation of the source on the proof's page, else any citation of the source.
  const onShowCitation = (sourceId: string, page: string) => {
        if (!editor || editor.isDestroyed) return false;
        type Found = { pos: number; cell: CellPlace | undefined };
        let found = null as Found | null;
        let any = null as Found | null;
        editor.state.doc.descendants((node, pos) => {
          for (const cited of citedOn(node)) {
            if (cited.sourceId !== sourceId) continue;
            any ??= { pos, cell: cellOf(cited) };
            const locator = typeof cited.locator === "string" ? cited.locator : "";
            if (locator !== "" && locator.split(/[-–,\s]/)[0] === page.split(/[-–,\s]/)[0]) found ??= { pos, cell: cellOf(cited) };
          }
          return found === null;
        });
        const at = found ?? any;
        if (!at) return false;
        showCitation(editor, at.pos, at.cell);
        return true;
  };
  // The page has no signed-in session: nothing of the proofs, only the list itself.
  if (signedOut) return children === undefined ? null : h(Fragment, null, children);
  const panel = { sources: read.sources, citations: read.citations, editable: read.editable, deps, onShowCitation };
  const requests = h(ProofRequests, { assignmentId, sources: read.sources });
  // ED-CIJELI: inside the list, where the prototype puts them (right.js vSrc srcTop, proofs.js srcOpen).
  if (children !== undefined) return h(SourceProofsPanel, { ...panel, requests, children });
  return h(Fragment, null,
    requests,
    bibliography && editor && !editor.isDestroyed && h(StudentBibliographyHost, { documentId, editor, assignmentId }),
    // ED-CIJELI (B90): the notebook of sources lives in the left panel (left/LeftSectionsHost NotebookMount), as in the prototype.
    // EDF-2 (P2): without a list of its own the proofs wait behind one entry, every function kept.
    h(Details, { summary: proofsHr.entry, ...{ "data-source-extras": "" }, children: h(SourceProofsPanel, panel) }),
  );
}
