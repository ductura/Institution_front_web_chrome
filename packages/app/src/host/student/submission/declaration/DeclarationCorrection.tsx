"use client";

// NF-3 PR-14 (E-9b, R-57, option b; PO-44, N-23): beside a declaration submitted with the work, the
// student may add a note to it, which the teacher sees with the summary; the confirmed declaration
// itself never changes. Withdrawing and submitting again stays the way to change it while the
// deadline runs (E-11b). The text waits for legal review, so the section carries that tag.
import { LinkArrow } from "@ductura/ui";
import { useState } from "react";

import type { SubmissionNote } from "../../../../../../../src/client/submission.ts";
import { saveNote } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import type { NoteAdded } from "../../../../../../../src/components/predaja/NoteDialog.tsx";
import { useOnline } from "../../../../../../../src/client/online-status.ts";
import look from "../../look/look.module.css";
import { FlowPart } from "../steps/Flow";
import flow from "../steps/flow.module.css";
import StepLink from "../steps/StepLink";
import NoteForm from "../summary/NoteForm";
import { NOTES } from "../summary/notes-port";
import { useDeclarationWords } from "./words";

/**
 * Whether the section is shown at all (PR-14). The owner chose option (b) in the prototype; the text is
 * tagged for legal review, and this one constant hides the section if the review asks for that.
 */
export const DECLARATION_NOTE_AFTER_SUBMISSION = true;

export type DeclarationCorrectionProps = {
  readonly assignmentId: string;
  /** "Povlačenje predaje" on step 5. */
  readonly receiptHref: string;
  /** For tests; the page appends over student.submission-notes.post. */
  readonly add?: (assignmentId: string, text: string) => Promise<NoteAdded>;
};

const realAdd = (assignmentId: string, text: string) => saveNote(NOTES, assignmentId, text);

export default function DeclarationCorrection({ assignmentId, receiptHref, add = realAdd }: DeclarationCorrectionProps) {
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<readonly SubmissionNote[]>([]);
  const words = useDeclarationWords();
  if (!DECLARATION_NOTE_AFTER_SUBMISSION || words === null) return null;
  const t = words.correction;
  return (
    <FlowPart id="sb-correction-h" title={t.title} tag={t.tag}>
      <p className={flow.fine}>{t.legal}</p>
      <p>{t.lead}</p>
      {added.length > 0 && (
        <>
          <p role="status">{t.added}</p>
          <ul className={flow.lines}>{added.map((note) => <li key={note.id}>{note.text}</li>)}</ul>
        </>
      )}
      {open
        ? (
          <NoteForm online={online} label={t.label} hint={t.hint} seenBy={t.seenBy}
            onAdd={(text) => add(assignmentId, text)}
            onAdded={(note) => { setAdded((list) => [...list, note]); setOpen(false); }}
            onCancel={() => setOpen(false)} />
        )
        : <StepLink className={look.btn} href="#sb-correction-h" onClick={() => setOpen(true)}>{t.open}</StepLink>}
      <p>{t.withdraw}</p>
      <StepLink href={receiptHref}>{t.toWithdraw}<LinkArrow /></StepLink>
    </FlowPart>
  );
}
