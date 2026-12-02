"use client";

import type { Editor } from "@tiptap/core";
import { useEffect } from "react";

import { defaultEffectiveStyle, effectiveStyle } from "../bibliography/student/styled-entries";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import "./citation-labels.css";
import { citationLabelKey, citationLabelPlugin } from "./citation-labels";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";

/** ED-CIJELI (C-45): draws the text of every citation in the body (see citation-labels.ts); renders nothing itself. */
function Labels({ editor, style }: { editor: Editor; style: CitationStyle }) {
  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(citationLabelPlugin(() => style));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(citationLabelKey); };
  }, [editor, style]);
  return null;
}

function Live({ editor, assignmentId }: { editor: Editor; assignmentId: string }) {
  return <Labels editor={editor} style={effectiveStyle(useInstitutionStyle(assignmentId)).style} />;
}

const FPZG = defaultEffectiveStyle().style;

/** The institution's style when the assignment is known, the default FPZG style otherwise. */
export function CitationLabels({ editor, assignmentId }: { editor: Editor; assignmentId?: string }) {
  return assignmentId ? <Live editor={editor} assignmentId={assignmentId} /> : <Labels editor={editor} style={FPZG} />;
}
