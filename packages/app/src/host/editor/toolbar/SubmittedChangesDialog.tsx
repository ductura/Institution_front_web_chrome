"use client";

// ED-OGL-26: the sample's `draftDiff` (ogledni-rad tools.js), one changed paragraph at a time with the old and the new words in
// the same paragraph. Its label reads "Predaja 1, izmjena 2 od 5", without the sample's dot.
import { Fragment, useState } from "react";

import { OglButton, OglEmpty, OglEntry, OglIconButton, OglInfoBox, OglModal, OglNote, OglTitleRow, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { useSheetTheme } from "@/components/shell/useSheetTheme";
import { wordDiff, type N11Part } from "../../teacher/n11/model";
import { toolbarBehaviourHr as t } from "./messages.hr";
import type { SubmittedChange, SubmittedChanges } from "./next-submitted-change";

/** Word by word; a paragraph over the bound of `wordDiff` is shown whole, the old one before the new one. */
function partsOf({ before, after }: SubmittedChange): readonly N11Part[] {
  return wordDiff(before, after) ?? [{ kind: "removed", text: before }, { kind: "added", text: after }];
}

export function SubmittedChangesDialog({ changes, onClose, onShow, onSubmit, onHistory }: {
  /** null while the last submission is being read. */
  changes: SubmittedChanges | null;
  onClose: () => void;
  onShow: (block: NonNullable<SubmittedChange["block"]>) => void;
  /** Missing when the page has no such window. */
  onSubmit?: () => void;
  onHistory?: () => void;
}) {
  const [index, setIndex] = useState(0);
  // The window stands outside the sheet, so the paragraph takes the sheet's paper itself.
  const paper = useSheetTheme();
  const list = changes?.kind === "ready" ? changes.changes : [];
  const change = list[index];
  const step = (by: 1 | -1) => setIndex((index + by + list.length) % list.length);
  return (
    <OglModal title={t.viewDiff} wide={Boolean(change)} onClose={onClose}>
      {!changes ? <p role="status">{t.diffLoading}</p>
        : changes.kind === "notice" ? <>
          <OglEmpty>{changes.message}</OglEmpty>
          {changes.unsent && onSubmit ? <OglEntry icon="Send" title={t.diffSubmit} onClick={onSubmit} /> : null}
        </>
        : !change ? <>
          <OglInfoBox title={changes.label} body={t.diffSame} />
          {onHistory ? <OglEntry icon="History" title={t.diffHistory} onClick={onHistory} /> : null}
        </>
        : <>
          <div className={`${oglStyles.flex} ${oglStyles.between}`}>
            <OglIconButton icon="ArrowLeft" label={t.diffPrevious} onClick={() => step(-1)} />
            <b role="status">{t.diffPlace(changes.label, index + 1, list.length)}</b>
            <OglIconButton icon="ArrowRight" label={t.diffNext} onClick={() => step(1)} />
          </div>
          <OglTitleRow title={change.heading ?? t.diffNoHeading} />
          <div className={oglStyles.preview} data-submitted-change="" data-sheet-theme={paper}>
            {partsOf(change).map(({ kind, text }, i, parts) => kind === "added" ? <ins key={i}>{text}</ins>
              : kind === "removed" ? <Fragment key={i}><del>{text}</del>{parts[i + 1]?.kind === "added" && !/\s$/.test(text) ? " " : null}</Fragment> : text)}
          </div>
          {change.block
            ? <OglButton kind="primary" icon="ArrowUpRight" onClick={() => onShow(change.block!)}>{t.diffShow}</OglButton>
            : <OglNote>{t.diffRemoved}</OglNote>}
          <OglNote>{t.diffScope}</OglNote>
        </>}
    </OglModal>
  );
}