"use client";

import type { Editor } from "@tiptap/core";
import { useEffect } from "react";

import { defaultEffectiveStyle, effectiveStyle } from "../bibliography/student/styled-entries";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import "./citation-labels.css";
import { citationLabelKey, citationLabelPlugin } from "./citation-labels";
import { footnoteSystemKey } from "../../../../../editor-core/src/editor/atoms-v3.ts";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";

/** ED-CIJELI (C-45): draws the text of every citation in the body (see citation-labels.ts); renders nothing itself. */
function Labels({ editor, style, footnote }: { editor: Editor; style: CitationStyle; footnote: boolean }) {
  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(citationLabelPlugin(() => style, () => footnote));
    // The core footnote numbers join the citations' numbers in the footnote system (display only, see atoms-v3).
    editor.view.dispatch(editor.state.tr.setMeta(footnoteSystemKey, footnote).setMeta("addToHistory", false));
    return () => {
      if (editor.isDestroyed) return;
      editor.unregisterPlugin(citationLabelKey);
      editor.view.dispatch(editor.state.tr.setMeta(footnoteSystemKey, false).setMeta("addToHistory", false));
    };
  }, [editor, style, footnote]);
  return null;
}

function Live({ editor, assignmentId }: { editor: Editor; assignmentId: string }) {
  const shown = effectiveStyle(useInstitutionStyle(assignmentId));
  return <Labels editor={editor} style={shown.style} footnote={shown.footnote} />;
}

const FPZG = defaultEffectiveStyle().style;

/** The institution's style when the assignment is known, the default FPZG style otherwise. */
export function CitationLabels({ editor, assignmentId }: { editor: Editor; assignmentId?: string }) {
  return assignmentId ? <Live editor={editor} assignmentId={assignmentId} /> : <Labels editor={editor} style={FPZG} footnote={false} />;
}
