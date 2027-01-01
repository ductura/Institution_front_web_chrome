"use client";

import type { Editor } from "@tiptap/core";
import { useMemo } from "react";

import { useLocalDocumentId, useLocalIsolatedEditIfAny } from "@/components/editor/LocalDocument";

import { commitFixWithPoint, type CommitFix } from "./fix-checkpoint";

/** R-139: the point-keeping way into the open work, for a host inside its LocalDocumentProvider. */
export function useCommitFix(editor: Editor | null): CommitFix {
  const documentId = useLocalDocumentId();
  const isolated = useLocalIsolatedEditIfAny();
  return useMemo(() => commitFixWithPoint(editor, documentId, isolated), [editor, documentId, isolated]);
}
