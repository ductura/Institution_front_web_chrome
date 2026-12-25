"use client";

// ED-OGL-26: the sample's `draftDiff` (ogledni-rad tools.js), one changed paragraph at a time. The sample mixes the old and the new
// words in one paragraph; a real, long paragraph is easier to follow as two sheets, "Prije" and "Sada" (Daniel, 21. 12.).
import { useState } from "react";

import { OglButton, OglEmpty, OglEntry, OglIconButton, OglInfoBox, OglModal, OglNote, OglTitleRow, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { useSheetTheme } from "@/components/shell/useSheetTheme";
import { wordDiff, type WordPart } from "../../shared/text-diff/word-diff";
import { toolbarBehaviourHr as t } from "./messages.hr";
import type { SubmittedChange, SubmittedChanges } from "./next-submitted-change";

/** `change` is the number of the change, the same one in both versions; undefined for text that stayed. */
type Piece = { text: string; change?: number };
type NumberedPart = WordPart & { change?: number };

/** Removed and added words with nothing but space between them are one change. */
function numbered(parts: readonly WordPart[]): NumberedPart[] {
  let change = 0;
  let open = false;
  return parts.map((part) => {
    if (part.kind === "same") {
      if (part.text.trim()) open = false;
      return part;
    }
    if (!open) change += 1;
    open = true;
    return { ...part, change };
  });
}

/** Word by word; a paragraph over the bound of `wordDiff` is marked whole. */
function partsOf({ before, after }: SubmittedChange): readonly WordPart[] {
  return wordDiff(before, after) ?? [{ kind: "removed", text: before }, { kind: "added", text: after }];
}

/** One version of the paragraph. Changed words next to each other are one mark, so a phrase reads as a phrase. */
function versionOf(parts: readonly NumberedPart[], kind: "removed" | "added"): Piece[] {
  const own = parts.filter((part) => part.kind === "same" || part.kind === kind);
  const pieces: Piece[] = [];
  own.forEach((part, i) => {
    const between = !part.text.trim() && own[i + 1]?.kind === kind ? own[i - 1]?.change : undefined;
    const change = part.change ?? between;
    const last = pieces.at(-1);
    if (last && last.change === change) last.text += part.text;
    else pieces.push({ text: part.text, change });
  });
  // The space around a changed phrase stays outside its mark.
  return pieces.flatMap((piece) => {
    const [, lead = "", words = "", trail = ""] = piece.change ? /^(\s*)(\S[\s\S]*\S|\S)(\s*)$/u.exec(piece.text) ?? [] : [];
    return words ? [{ text: lead }, { text: words, change: piece.change }, { text: trail }].filter(({ text }) => text) : [piece];
  });
}

const changedWords = (pieces: readonly Piece[]) => pieces.reduce((sum, { text, change }) =>
  sum + (change ? text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0 : 0), 0);

/** The two versions with a line between them; pointing at a change also lights up its pair in the other version. */
function Versions({ parts, font }: { parts: readonly NumberedPart[]; font?: string }) {
  const [active, setActive] = useState<number>();
  const several = parts.some(({ change }) => change === 2);
  return (
    <div className={oglStyles.versions} data-numbered={several || undefined}
      onPointerOver={(event) => setActive(Number((event.target as Element).closest<HTMLElement>("[data-change]")?.dataset.change) || undefined)}
      // A finger leaves as soon as it lifts; its choice stays until the next touch.
      onPointerLeave={(event) => { if (event.pointerType === "mouse") setActive(undefined); }}>
      <Version name={t.diffBefore} pieces={versionOf(parts, "removed")} mark="del" count={t.diffDeleted} none={t.diffWasNot} font={font} active={active} />
      <Version name={t.diffAfter} pieces={versionOf(parts, "added")} mark="ins" count={t.diffAdded} none={t.diffRemoved} font={font} active={active} />
    </div>
  );
}

function Version({ name, pieces, mark: Mark, count, none, font, active }: {
  name: string; pieces: readonly Piece[]; mark: "del" | "ins"; count: (words: number) => string;
  /** Said in place of the sheet when the paragraph is not in this version. */
  none: string;
  font?: string;
  active?: number;
}) {
  // The window stands outside the sheet, so the paragraph takes the sheet's paper itself.
  const paper = useSheetTheme();
  const words = changedWords(pieces);
  return (
    <section aria-label={name}>
      <p className={oglStyles.versionName}><b>{name}</b>{words ? <span>{count(words)}</span> : null}</p>
      {pieces.length ? (
        <div className={oglStyles.preview} data-submitted-change={Mark} data-sheet-theme={paper} style={{ fontFamily: font }}>
          {pieces.map(({ text, change }, i) => change ? <Mark key={i} data-change={change} data-active={change === active || undefined}>{text}</Mark> : text)}
        </div>
      ) : <OglEmpty>{none}</OglEmpty>}
    </section>
  );
}

export function SubmittedChangesDialog({ changes, font, onClose, onShow, onSubmit, onHistory }: {
  /** null while the last submission is being read. */
  changes: SubmittedChanges | null;
  /** The font family of the sheet; the paragraph is shown in the same one. */
  font?: string;
  onClose: () => void;
  onShow: (block: NonNullable<SubmittedChange["block"]>) => void;
  /** Missing when the page has no such window. */
  onSubmit?: () => void;
  onHistory?: () => void;
}) {
  const [chosen, setIndex] = useState(0);
  const list = changes?.kind === "ready" ? changes.changes : [];
  // Read again while the window is open, the list can be shorter; past its end is not "nothing changed".
  const index = Math.min(chosen, Math.max(0, list.length - 1));
  const change = list[index];
  const parts = change ? numbered(partsOf(change)) : [];
  const step = (by: 1 | -1) => setIndex((index + by + list.length) % list.length);
  return (
    <OglModal title={t.viewDiff} wide size={change ? "compare" : undefined} onClose={onClose}>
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
          <Versions key={index} parts={parts} font={font} />
          {change.block ? <OglButton kind="primary" icon="ArrowUpRight" onClick={() => onShow(change.block!)}>{t.diffShow}</OglButton> : null}
          <OglNote>{t.diffScope}</OglNote>
        </>}
    </OglModal>
  );
}
