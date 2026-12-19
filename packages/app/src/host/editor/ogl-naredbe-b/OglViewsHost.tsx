"use client";

// ED-OGL-3b: answers the requests for the sample's overviews (view-request.ts) with the dialog of the open work.
import { useState } from "react";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { TextViewsDialog } from "./TextViewsDialog";
import { wantedOglView, type OglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";

export function OglViewsHost() {
  const editor = useLocalEditorIfAny();
  const [view, setView] = useState<OglView | null>(null);
  useDialogRequest("oglViews", () => setView(wantedOglView()), editor !== null && editor !== undefined);
  if (!view || !editor || editor.isDestroyed) return null;
  return <TextViewsDialog editor={editor} view={view} onClose={() => setView(null)} />;
}
