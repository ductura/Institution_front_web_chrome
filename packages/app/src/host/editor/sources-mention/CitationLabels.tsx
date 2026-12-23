"use client";

import type { Editor } from "@tiptap/core";
import { useEffect } from "react";

import { defaultEffectiveStyle, effectiveStyle } from "../bibliography/student/styled-entries";
import { styleNameOf } from "../citation-styles/catalog";
import { citationStyleText } from "../citation-styles/messages.hr";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import "./citation-labels.css";
import { citationLabelKey, citationLabelPlugin } from "./citation-labels";
import { footnoteSystemKey } from "../../../../../editor-core/src/editor/atoms-v3.ts";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";

/** ED-CIJELI (C-45): draws the text of every citation in the body (see citation-labels.ts); renders nothing itself. */
function Labels({ editor, style, footnote, name }: { editor: Editor; style: CitationStyle; footnote: boolean; name: string | null }) {
  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(citationLabelPlugin(() => style, () => footnote, () => name));
    // The core footnote numbers join the citations' numbers in the footnote system (display only, see atoms-v3).
    editor.view.dispatch(editor.state.tr.setMeta(footnoteSystemKey, footnote).setMeta("addToHistory", false));
    return () => {
      if (editor.isDestroyed) return;
      editor.unregisterPlugin(citationLabelKey);
      editor.view.dispatch(editor.state.tr.setMeta(footnoteSystemKey, false).setMeta("addToHistory", false));
    };
  }, [editor, style, footnote, name]);
  return null;
}

function Live({ editor, assignmentId }: { editor: Editor; assignmentId: string }) {
  const shown = effectiveStyle(useInstitutionStyle(assignmentId));
  // The name is given only when the institution's own style is shown, never for the default that stands in for it.
  const name = shown.footnote ? citationStyleText.footnoteName : shown.note ? null : styleNameOf(shown.id);
  return <Labels editor={editor} style={shown.style} footnote={shown.footnote} name={name} />;
}

const FPZG = defaultEffectiveStyle().style;

/** The institution's style when the assignment is known, the default FPZG style otherwise. */
export function CitationLabels({ editor, assignmentId }: { editor: Editor; assignmentId?: string }) {
  return assignmentId ? <Live editor={editor} assignmentId={assignmentId} /> : <Labels editor={editor} style={FPZG} footnote={false} name={null} />;
}
