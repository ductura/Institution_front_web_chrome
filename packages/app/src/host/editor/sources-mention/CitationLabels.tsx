"use client";

import type { Editor } from "@tiptap/core";
import { useEffect } from "react";

import { defaultEffectiveStyle, effectiveStyle, type EffectiveStyle } from "../bibliography/student/styled-entries";
import { styleNameOf } from "../citation-styles/catalog";
import { citationStyleText } from "../citation-styles/messages.hr";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import "./citation-labels.css";
import { beforePlainCopy, citationLabelKey, citationLabelPlugin } from "./citation-labels";
import { footnoteSystemKey } from "../../../../../editor-core/src/editor/atoms-v3.ts";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";

/** ED-CIJELI (C-45): draws the text of every citation in the body (see citation-labels.ts); renders nothing itself. */
function Labels({ editor, style, footnote, name }: { editor: Editor; style: CitationStyle; footnote: boolean; name: string | null }) {
  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(citationLabelPlugin(() => style, () => footnote, () => name, editor.schema), beforePlainCopy);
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

function Shown({ editor, shown }: { editor: Editor; shown: EffectiveStyle }) {
  // The name is given only when the institution's own style is shown, never for the default that stands in for it.
  const name = shown.footnote ? citationStyleText.footnoteName : shown.note ? null : styleNameOf(shown.id);
  return <Labels editor={editor} style={shown.style} footnote={shown.footnote} name={name} />;
}

function Live({ editor, assignmentId }: { editor: Editor; assignmentId: string }) {
  return <Shown editor={editor} shown={effectiveStyle(useInstitutionStyle(assignmentId))} />;
}

const FPZG = defaultEffectiveStyle().style;

/**
 * The institution's style when the assignment is known, the default FPZG style otherwise. A submitted work gives the
 * style of its submission in `shown` (D-332); the institution's present style is then not read.
 */
export function CitationLabels({ editor, assignmentId, shown }: { editor: Editor; assignmentId?: string; shown?: EffectiveStyle }) {
  if (shown) return <Shown editor={editor} shown={shown} />;
  return assignmentId ? <Live editor={editor} assignmentId={assignmentId} /> : <Labels editor={editor} style={FPZG} footnote={false} name={null} />;
}
