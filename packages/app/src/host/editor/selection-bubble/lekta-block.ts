// ED-POB-12: a right click on a finding that has a repair offers it first, under "Lekta". Choosing it is the
// confirmation: the words before and after stand in the entry, and one Ctrl+Z takes the change back.
import type { Editor } from "@tiptap/core";

import type { MenuEntry } from "@ductura/ui";
// The direct modules: the index also exports the panel, which would pull the review into the first load (IDE-B1).
import { applyFix, scanFixes, type TextFix } from "@/components/editor/text-fixes/fixes";
import { textFixesMessagesHr } from "@/components/editor/text-fixes/messages.hr";

import { withPoint, type CommitFix, type FixResult } from "../fix-checkpoint/fix-checkpoint";
import { replaceHinted } from "../hints/hints-insert";
import { hintsAt, replacementFor, type Hint } from "../hints/hints-model";
import { KEY } from "../hints/hints-plugin";
import { selectionBubbleHr as t } from "./messages.hr";

const FIX = "lekta-fix:";
const ALT = "lekta-alt:";

/** One side of a repair, with spaces that would not be seen written out. */
function side(fix: TextFix, which: "removed" | "added"): string {
  return fix.change.map((part) => (part.kind === "same" ? part.text : part[which])).join("")
    .replaceAll("  ", "␣␣").replaceAll("\u00a0", "⍽");
}

const hintOf = (editor: Editor, pos: number): Hint | undefined =>
  hintsAt(KEY.getState(editor.state)?.hints ?? [], pos)
    .find((h) => h.kind === "short" || (h.kind === "abbr" ? h.full !== "" : "alts" in h && h.alts.length > 0));

const fixAt = (editor: Editor, pos: number) => {
  const scan = scanFixes(editor.state.doc);
  const fix = scan.fixes.find((f) => f.edits.some((e) => pos >= e.from - 1 && pos <= e.to + 1));
  return { scan, fix };
};

/** The entries of the finding at `pos`; none where nothing there can be repaired. */
export function lektaEntries(editor: Editor, pos: number): MenuEntry[] {
  const items: MenuEntry[] = [];
  const { fix } = fixAt(editor, pos);
  if (fix) {
    items.push({ kind: "item", id: FIX + fix.id, label: `${t.lektaFix}: ${textFixesMessagesHr.kind[fix.kind]}`, hint: `${side(fix, "removed")} → ${side(fix, "added")}`, stacked: true });
  }
  const hint = hintOf(editor, pos);
  if (hint) {
    const word = editor.state.doc.textBetween(hint.from, hint.to, "", "\ufffc");
    const alts = hint.kind === "short" ? [hint.joined] : hint.kind === "abbr" ? [`${hint.full} (${hint.ab})`] : "alts" in hint ? hint.alts : [];
    alts.forEach((alt, i) => items.push({ kind: "item", id: `${ALT}${i}`, label: `${t.lektaReplace}: ${replacementFor(hint, word, alt)}`, hint: word }));
  }
  return items.length ? [{ kind: "heading", label: t.lekta }, ...items] : [];
}

/** Runs one of the entries above; false for any other id. `pos` is where the menu was opened. With `commit` the text
 *  changes only after the point before it is kept (R-139). */
export function runLektaEntry(editor: Editor, id: string, pos: number, commit?: CommitFix, done?: (result: FixResult) => void): boolean {
  if (id.startsWith(FIX)) {
    const outcome = applyFix(editor.state, scanFixes(editor.state.doc), id.slice(FIX.length));
    if (outcome.ok) withPoint(commit, editor, outcome.tr, (result) => done?.(result));
    return true;
  }
  if (!id.startsWith(ALT)) return false;
  const hint = hintOf(editor, pos);
  if (!hint) return true;
  const alts = hint.kind === "short" ? [hint.joined] : hint.kind === "abbr" ? [`${hint.full} (${hint.ab})`] : "alts" in hint ? hint.alts : [];
  const alt = alts[Number(id.slice(ALT.length))];
  if (alt !== undefined) replaceHinted(editor, hint, alt, { commit, done });
  return true;
}
