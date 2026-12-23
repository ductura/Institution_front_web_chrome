"use client";

// ED-OGL-4 "Struktura rada" of the sample (faculties.js structureDialog): every section of the skeleton, those the work
// already has ticked off; the student picks which of the others to add.
import type { Editor } from "@tiptap/core";
import { useState } from "react";

import { dialogOffered, requestDialog } from "@/components/editor/commands/dialog-request";
import { requestSampleA, sampleAOffered } from "@/components/editor/commands/sample-a-request";
import { OglButton, OglFoot, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";

import { OglGlyph, OglPick } from "../ogl-naredbe-b/OglRow";
import views from "../ogl-naredbe-b/OglViews.module.css";
import type { RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import { addMissingStructure, structureSections } from "./new-work-skeleton";

export const missingStructureHr = {
  menu: "Dopuni strukturu rada…",
  title: "Struktura rada",
  intro: "Dodaju se naslovi i prazna mjesta za pisanje. Odlomci i postojeći redoslijed ostaju sačuvani. Izjavu o autorstvu ispunjava student.",
  none: "Rad već ima sve naslove kostura.",
  present: "Već postoji",
  byRules: "Profil pravila",
  suggested: "Prijedlog",
  chapter: "Vlastito poglavlje",
  order: "Redoslijed",
  save: "Dodaj odabrano",
  done: (n: number) => `Dodano naslova: ${n}.`,
} as const;

export function MissingStructureDialog({ editor, profile, onClose, onDone }: { editor: Editor; profile: RuleProfile | null; onClose: () => void; onDone?: (added: number) => void }) {
  const sections = structureSections(editor.state.doc, profile);
  const [picked, setPicked] = useState<string[]>(() => sections.filter((s) => !s.present).map((s) => s.key));
  const [error, setError] = useState<string>();
  const confirm = () => {
    const added = addMissingStructure(editor, profile, picked);
    if (added === null) { setError(t.applyError); return; }
    onDone?.(added);
    onClose();
  };
  return (
    <OglModal wide title={missingStructureHr.title} error={error} onClose={onClose}>
      {sections.map((s) => (
        <OglPick key={s.key} title={s.title} present={s.present} checked={!s.present && picked.includes(s.key)}
          small={s.present ? missingStructureHr.present : s.byRules ? missingStructureHr.byRules : missingStructureHr.suggested}
          onChange={() => setPicked((now) => now.includes(s.key) ? now.filter((k) => k !== s.key) : [...now, s.key])} />
      ))}
      <div className={views.structActions}>
        {dialogOffered("chapter") && <OglButton kind="quiet" onClick={() => { onClose(); requestDialog("chapter"); }}><OglGlyph name="Plus" />{missingStructureHr.chapter}</OglButton>}
        {sampleAOffered() && <OglButton kind="quiet" onClick={() => { onClose(); requestSampleA("order"); }}><OglGlyph name="ListOrdered" />{missingStructureHr.order}</OglButton>}
      </div>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" disabled={picked.length === 0} onClick={confirm}><OglGlyph name="Plus" />{missingStructureHr.save}</OglButton>
      </OglFoot>
      <OglNote>{sections.every((s) => s.present) ? missingStructureHr.none : missingStructureHr.intro}</OglNote>
    </OglModal>
  );
}
