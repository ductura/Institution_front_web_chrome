"use client";

// ED-75 and ED-91: what the bubble and the right-click menu do to the selected text (or at the caret). Each
// action runs the path the rest of the editor already has; one place, so the two never drift apart.
import type { Editor } from "@tiptap/core";
import { useCallback } from "react";

import { changeSelectionCase } from "@/components/editor/commands/case-transform";
import { duplicateBlocksInEditor, moveParagraphInEditor, removeBlocksInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { insertAcademicAtom } from "@/components/editor/footnotes/inline-atoms";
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
import { readStashSelection } from "../left/stash-selection";
import { MAX_STASH, parseStash, stashAdd } from "../left/left-model";
import { useDeviceValue } from "../left/use-left";
import { tableInUse } from "../table/table-edit";
import { selectionBubbleHr as t } from "./messages.hr";
import { isBlockAction } from "./selection-action-event";

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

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
  const [stash, setStash] = useDeviceValue("stash", workId, parseStash, [], "discard");
  const toast = useStudentToast();

  return useCallback((id: string) => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    // While the student writes in a cell the editor's selection is still where it was in the text: the block is the table.
    const table = isBlockAction(id) || id === "convert" ? tableInUse(editor) : null;
    if (table) editor.commands.setNodeSelection(table.target.pos);
    const { to } = editor.state.selection;
    const { text } = selectionFacts(editor, version);
    const toClipboard = async (cut: boolean) => {
      try {
        await navigator.clipboard.writeText(text);
        if (cut) editor.chain().deleteSelection().focus().run();
      } catch {
        toast(t.failed, "error");
      }
    };
    switch (id) {
      case "comment":
        requestPanel("comments");
        askComment("");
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
        const part = readStashSelection(editor);
        if (part.kind === "empty") return;
        if (part.kind !== "ready") return toast(leftHr.stash[part.kind], "error");
        if (stash.length >= MAX_STASH) return toast(leftHr.stash.full, "error");
        if (!setStash(stashAdd(stash, part.text, newId(), new Date().toISOString()))) return toast(t.stashFailed, "error");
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
      case "removeBlock":
        if (removeBlocksInEditor(editor)) toast(t.blockRemoved);
        else toast(t.failed, "error");
        return;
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
      case "copy":
        void toClipboard(id === "cut");
        return;
    }
  }, [editor, version, stash, setStash, toast]);
}
