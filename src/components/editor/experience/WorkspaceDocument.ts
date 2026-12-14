"use client";

import type { Editor } from "@tiptap/core";
import { createContext, useContext } from "react";

import { useLocalEditorIfAny } from "../LocalDocument";

/** An immutable snapshot can supply the same outline without opening a writing journal. */
export const WorkspaceDocument = createContext<Editor | null>(null);

export function useWorkspaceEditor(): Editor | null {
  const live = useLocalEditorIfAny();
  const snapshot = useContext(WorkspaceDocument);
  return live ?? snapshot;
}
