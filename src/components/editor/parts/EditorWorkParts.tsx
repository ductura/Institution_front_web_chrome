"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/react";

import { OglButton, OglFoot, OglModal } from "../ogl-modal/OglModal";
import { NotationDialog } from "../../../../packages/app/src/host/editor/notation/NotationDialog";
import { WorkPartsDialog, type ContextualWorkPart } from "./WorkPartsDialog";
import { workPartsMessages as t } from "./messages.hr";
import { overwritesWorkPart, readWorkParts, readWorkPartsDisplay, workPartPositions, writeWorkParts, writeWorkPartsDisplay } from "./work-parts-document";

export function EditorWorkParts({ editor, storageKey, initialPart, onClose }: {
  editor: Editor; storageKey: string; initialPart?: ContextualWorkPart | null; onClose: () => void;
}) {
  const [initial] = useState(() => {
    const doc = editor.state.doc;
    const display = readWorkPartsDisplay(storageKey);
    return { doc, display, parts: readWorkParts(doc, display) };
  });
  const [doc, setDoc] = useState(initial.doc);
  const [notation, setNotation] = useState(false);
  if (!initial.parts) return (
    <OglModal title={t.title} error={t.ambiguous} onClose={onClose}>
      <OglFoot><OglButton kind="primary" onClick={onClose}>{t.close}</OglButton></OglFoot>
    </OglModal>
  );
  const original = initial.parts;
  return (<>
    <WorkPartsDialog onOpenNotation={() => setNotation(true)} value={original} declarationTemplate={t.declarationTemplate} initialPart={initialPart} onClose={onClose}
      requiresConfirmation={(value) => overwritesWorkPart(original, value)} onApply={(value) => {
      if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== doc) return false;
      const tr = editor.state.tr;
      if (!writeWorkParts(tr, value) || !writeWorkPartsDisplay(storageKey, initial.display, value)) return false;
      if (tr.docChanged) editor.view.dispatch(tr);
      if (initialPart && value[initialPart].enabled) {
        requestAnimationFrame(() => {
          if (editor.isDestroyed || !editor.isEditable) return;
          const section = workPartPositions(editor.state.doc)[initialPart];
          if (section) editor.chain().setTextSelection(section.from + 1).scrollIntoView().focus().run();
        });
      }
      return true;
    }} />
    {/* The list is written at once, so the window under it takes the changed text as its own. */}
    {notation && <NotationDialog editor={editor} onClose={() => { setDoc(editor.state.doc); setNotation(false); }} />}
  </>);
}
