"use client";

// The sample's "Priprema za obranu" modal (tools.js `explain('defense')`): a box "Objasni vlastitim riječima", then one entry per
// chapter heading with the question it calls for; an entry takes the writer to the heading. V19: or the questions of one member of
// an imagined committee.
import { useMemo, useState } from "react";
import type { Editor } from "@tiptap/core";

import { useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { OglButton, OglEmpty, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglLead, OglRow } from "../ogl-naredbe-b/OglRow";
import { Committee } from "./Committee";
import { MEMBERS, type MemberId } from "./committee-model";
import { committeeHr } from "./committee.messages.hr";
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

export function DefenseDialog({ editor, assignmentId, onClose }: { editor: Editor; assignmentId: string; onClose: () => void }) {
  const heads = useMemo(() => headingsOf(editor), [editor]);
  const [member, setMember] = useState<MemberId | null>(null);
  if (useLocalSignedOutIfAny()) return null;
  const go = (pos: number) => {
    if (editor.isDestroyed) return;
    editor.chain().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).scrollIntoView().focus().run();
    onClose();
  };
  return (
    <OglModal title={t.defense} wide onClose={onClose} closeLabel={t.close}>
      <div className={`${oglStyles.flex} ${oglStyles.wrap}`} role="group" aria-label={committeeHr.choose}>
        {[null, ...MEMBERS].map((id) => (
          <OglButton key={id ?? "chapters"} kind={member === id ? "primary" : "soft"} aria-pressed={member === id} onClick={() => setMember(id)}>
            {id === null ? committeeHr.chapters : committeeHr.members[id].name}
          </OglButton>
        ))}
      </div>
      {member !== null ? <Committee member={member} headings={heads} assignmentId={assignmentId} onGo={go} /> : <>
        <OglLead title={DEFENSE_INTRO.title}>{DEFENSE_INTRO.body}</OglLead>
        {heads.length === 0 ? <OglEmpty>{t.noHeadings}</OglEmpty> : heads.map((h) => (
          <OglRow key={h.pos} data-entry={`go:${h.pos}`} icon="Lightbulb" title={h.text} small={promptFor(h.text)} onClick={() => go(h.pos)} />
        ))}
      </>}
    </OglModal>
  );
}
