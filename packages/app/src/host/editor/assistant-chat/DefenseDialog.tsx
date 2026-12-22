"use client";

// The sample's "Priprema za obranu" modal (tools.js `explain('defense')`): a box "Objasni vlastitim riječima", then one entry per
// chapter heading with the question it calls for; an entry takes the writer to the heading.
import { useMemo } from "react";
import type { Editor } from "@tiptap/core";

import { OglEmpty, OglInfoBox, OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglRow } from "../ogl-naredbe-b/OglRow";
import { DEFENSE_INTRO, promptFor } from "./defense-prompts";
import { guidanceHr as t } from "./guidance.messages.hr";

export type DefenseHeading = { readonly pos: number; readonly text: string };

/** The headings of the work in order, with the position of each. */
export function headingsOf(editor: Editor): DefenseHeading[] {
  const found: DefenseHeading[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading" && node.textContent.trim() !== "") found.push({ pos, text: node.textContent.trim() });
    return true;
  });
  return found;
}

export function DefenseDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const heads = useMemo(() => headingsOf(editor), [editor]);
  const go = (pos: number) => {
    if (editor.isDestroyed) return;
    editor.chain().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).scrollIntoView().focus().run();
    onClose();
  };
  return (
    <OglModal title={t.defense} wide onClose={onClose} closeLabel={t.close}>
      <OglInfoBox title={DEFENSE_INTRO.title} body={DEFENSE_INTRO.body} />
      {heads.length === 0 ? <OglEmpty>{t.noHeadings}</OglEmpty> : heads.map((h) => (
        <OglRow key={h.pos} data-entry={`go:${h.pos}`} icon="Lightbulb" title={h.text} small={promptFor(h.text)} onClick={() => go(h.pos)} />
      ))}
    </OglModal>
  );
}
