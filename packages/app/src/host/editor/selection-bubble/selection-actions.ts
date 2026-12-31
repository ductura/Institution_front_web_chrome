"use client";

// ED-75 and ED-91: what the bubble and the right-click menu do to the selected text (or at the caret). Each
// action runs the path the rest of the editor already has; one place, so the two never drift apart.
import type { Editor } from "@tiptap/core";
import { useCallback } from "react";

import { changeSelectionCase } from "@/components/editor/commands/case-transform";
import { duplicateBlocksInEditor, moveParagraphInEditor, removeBlocksInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { insertAcademicAtom } from "@/components/editor/footnotes/inline-atoms";
import { ON_BLOCK, ON_SELECTION } from "@/components/editor/commands/palette-hidden";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { convertBlock, insertHole } from "@/components/editor/toolbar-menu";
import { requestCiteAtCaret } from "@/components/editor/triggers/TriggerPopover";

import { claimAt } from "../claim-source/claim";
import { claimSourceHr } from "../claim-source/messages.hr";
import { requestClaimSource } from "../sources-mention/new-source-request";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { askComment } from "../comments/ask-comment";
import { selectionToFootnote, selectionToFootnoteHr } from "../footnote/selection-to-footnote";
import { askToConvert } from "../convert/ask-to-convert";
import { leftHr } from "../left/messages.hr";
import { keepStashRange } from "../left/use-left";
import { tableInUse } from "../table/table-edit";
import { blockInUse, selectionInUse } from "../text-focus";
import { selectionBubbleHr as t } from "./messages.hr";
import { isBlockAction } from "./selection-action-event";

export type SelectionFacts = { readonly text: string; readonly inQuote: boolean; readonly footnote: boolean };

/** What the selection is: its text, whether it already stands in a quote, whether a footnote can take it. */
export function selectionFacts(editor: Editor, version: number | undefined): SelectionFacts {
  const { from, to, empty } = editor.state.selection;
  return {
    text: empty ? "" : editor.state.doc.textBetween(from, to, " ", " "),
    inQuote: editor.isActive("quote"),
    footnote: !empty && insertAcademicAtom(editor.state, version, "footnote", { text: "x" }) !== null,
  };
}

/** Runs one action by its id (the bubble's and the right-click menu's ids); unknown ids do nothing. */
export function useSelectionActions(editor: Editor | null, workId: string, version: number | undefined): (id: string) => void {
  const toast = useStudentToast();

  return useCallback((id: string) => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    // Asked before the table is picked: from a field beside the sheet no block is in use, not even the table of the last cell.
    if (ON_BLOCK.has(id) && !blockInUse(editor)) return toast(t.failed, "error");
    // While the student writes in a cell the editor's selection is still where it was in the text: the block is the table.
    const table = isBlockAction(id) || id === "convert" || id === "tableToText" ? tableInUse(editor) : null;
    if (table) editor.commands.setNodeSelection(table.target.pos);
    // A selection left in the text while the cursor is in a title or a cell is not the student's choice: nothing of it changes.
    if (ON_SELECTION.has(id) && !selectionInUse(editor)) return toast(t.failed, "error");
    const { to } = editor.state.selection;
    const { text } = selectionFacts(editor, version);
    const copyText = async () => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        toast(t.failed, "error");
      }
    };
    switch (id) {
      case "comment":
        requestPanel("comments");
        askComment("");
        return;
      // ED-POB-12: the same new comment, with its first line already saying whom it asks. Nothing is sent from here.
      case "askMentor":
        requestPanel("comments");
        askComment(t.askMentorDraft);
        return;
      case "cite":
      case "citeAfter":
        editor.chain().setTextSelection(to).focus().run();
        if (!requestCiteAtCaret(editor)) requestPanel("sources");
        return;
      case "findSource": {
        const claim = claimAt(editor.state);
        if (claim === null) return toast(claimSourceHr.none, "error");
        // The claim is selected, so a citation added from the dialog goes after it. No focus(): the dialog takes it.
        editor.commands.setTextSelection({ from: claim.from, to: claim.to });
        if (!requestClaimSource(claim.query)) toast(t.failed, "error");
        return;
      }
      case "toQuote":
        if (!convertBlock(editor, "quote")) toast(t.failed, "error");
        return;
      case "toFootnote": {
        const done = selectionToFootnote(editor, version);
        return done === "done" ? toast(t.footnoteDone) : toast(selectionToFootnoteHr[done], "error");
      }
      case "stash": {
        if (text.trim() === "") return;
        const result = keepStashRange(editor, workId);
        if (result !== "kept") return toast(result === "notKept" ? t.stashFailed : leftHr.stash[result], "error");
        editor.chain().deleteSelection().focus().run();
        return toast(t.stashed);
      }
      case "hole":
        if (!insertHole(editor)) toast(t.failed, "error");
        return;
      case "bold":
        editor.chain().focus().toggleBold().run();
        return;
      case "italic":
        editor.chain().focus().toggleItalic().run();
        return;
      case "caseUp":
      case "caseLow":
      case "caseFirst":
        // ED-OGL-3 "Promijeni odabir": the letters change, the marks stay.
        if (!changeSelectionCase(editor, id === "caseUp" ? "upper" : id === "caseLow" ? "lower" : "first")) toast(t.caseNothing, "error");
        return;
      case "moveParagraphUp":
      case "moveParagraphDown":
        // ED-OGL-3 "Pomakni odlomak": one cut and insert that keeps the block's id.
        if (!moveParagraphInEditor(editor, id === "moveParagraphUp" ? "up" : "down")) toast(t.paragraphEdge, "error");
        return;
      // ED-POB-81: the same for every block the selection touches, a selected table or picture too.
      case "duplicateBlock":
        if (!duplicateBlocksInEditor(editor)) toast(t.failed, "error");
        return;
      case "removeBlock": {
        const before = editor.state.doc;
        if (!removeBlocksInEditor(editor) || editor.state.doc === before) return toast(t.failed, "error");
        // Uredi returns focus to its button. Otherwise Ctrl+Z can undo native typing in a surviving cell.
        editor.view.focus();
        toast(t.blockRemoved);
        return;
      }
      case "convert":
        askToConvert(editor);
        return;
      case "toTable":
        askToConvert(editor, "table");
        return;
      case "tableToText":
        askToConvert(editor, "paragraph");
        return;
      case "cut":
        // The browser's own cut, the one Ctrl+X makes: the editor fills the clipboard and the record reads it as a cut.
        editor.view.focus();
        if (!document.execCommand("cut")) toast(t.failed, "error");
        return;
      case "copy":
        void copyText();
        return;
    }
  }, [editor, version, workId, toast]);
}
