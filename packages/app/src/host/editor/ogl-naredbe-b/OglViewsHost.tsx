"use client";

// ED-OGL-3b: answers the requests for the sample's overviews (view-request.ts) with the dialog of the open work, and the
// request for "Prilagodi panele", which needs no open text.
import { useState } from "react";

import { useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { DefenseDialog } from "../assistant-chat/DefenseDialog";
import { PanelsDialog } from "../ogl-alati/PanelsDialog";
import { StashDialog } from "./StashDialog";
import { TextViewsDialog } from "./TextViewsDialog";
import { VariantDialog } from "./VariantDialog";
import { wantedOglView, type OglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";

export function OglViewsHost({ workId }: { workId: string }) {
  const editor = useLocalEditorIfAny();
  const [view, setView] = useState<OglView | null>(null);
  useDialogRequest("oglViews", () => setView(wantedOglView()), editor !== null && editor !== undefined);
  const [panels, setPanels] = useState(false);
  useDialogRequest("panels", () => setPanels(true));
  const [stash, setStash] = useState(false);
  useDialogRequest("stash", () => setStash(true), editor !== null && editor !== undefined);
  const [variant, setVariant] = useState(false);
  useDialogRequest("variant", () => setVariant(true), editor !== null && editor !== undefined);
  return (
    <>
      {view === "defense" && editor && !editor.isDestroyed ? <DefenseDialog editor={editor} assignmentId={workId} onClose={() => setView(null)} /> : null}
      {view && view !== "defense" && editor && !editor.isDestroyed ? <TextViewsDialog editor={editor} view={view} onClose={() => setView(null)} /> : null}
      {panels ? <PanelsDialog open onClose={() => setPanels(false)} /> : null}
      {stash && editor && !editor.isDestroyed ? <StashDialog editor={editor} workId={workId} onClose={() => setStash(false)} /> : null}
      {variant && editor && !editor.isDestroyed ? <VariantDialog editor={editor} workId={workId} onClose={() => setVariant(false)} /> : null}
    </>
  );
}
