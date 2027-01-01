"use client";

import { useEffect, useMemo, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { stepHit } from "@ductura/ui";

import { chapterRange, matchInScope, type FindScope } from "../find/find-scope";
import { FIND_HIGHLIGHTS, findHighlightPlugin } from "../find/find-highlights";
import { findRowHr as t } from "../find/messages.hr";
import { findMatches, inSourceQuote, replaceEvery, replaceOne, type HostOutcome } from "./find-replace-model";

/**
 * Brings the hit into view. The editor's own `scrollIntoView` does nothing while the caret is in the search field (ProseMirror
 * scrolls only for a selection inside the text), so the element that holds the hit is scrolled instead. Selecting the hit
 * has already drawn its block in a long chapter, which may have been a placeholder until then.
 */
function revealMatch(editor: Editor, from: number, atom: boolean) {
  const node = atom ? editor.view.nodeDOM(from) : editor.view.domAtPos(from, 1).node;
  const element = node instanceof Element ? node : node?.parentElement;
  element?.scrollIntoView?.({ block: "center", inline: "nearest" });
}

/**
 * The state and the actions of find and replace over one editor, shared by the find row (`FindRow`) and the dialog
 * (`FindReplaceDialog`) so there is one search: the same core (`searchDocument`), the same rules (no replacing in a
 * source quote, one undo step for "replace all", a locked work is searched but not changed). It also draws the hit
 * highlights while it is mounted.
 */
export function useFindReplace(editor: Editor) {
  const [query, setQueryState] = useState("");
  const [replacement, setReplacement] = useState("");
  const [scope, setScopeState] = useState<FindScope>("all");
  const [matchCase, setMatchCaseState] = useState(false);
  const [wholeWord, setWholeWordState] = useState(false);
  const [ignoreDiacritics, setIgnoreDiacriticsState] = useState(false);
  const [wildcards, setWildcardsState] = useState(false);
  const [current, setCurrent] = useState(0);
  const [message, setMessage] = useState("");
  // ED-POB-06: counts the actions, so that the same outcome twice is written anew and read again.
  const [said, setSaid] = useState(0);
  const view = useEditorState({ editor, selector: ({ editor: e }) => ({ doc: e.state.doc, editable: e.isEditable, head: e.state.selection.head }) });
  const doc = view?.doc ?? editor.state.doc;
  const editable = view?.editable ?? editor.isEditable;
  const head = view?.head ?? editor.state.selection.head;

  const { from, to } = scope === "chap" ? chapterRange(doc, head) : { from: 0, to: doc.content.size };
  const result = useMemo(
    () => findMatches(doc, query, matchCase, matchInScope(doc, scope, from, to), wholeWord, ignoreDiacritics, wildcards),
    [doc, query, matchCase, scope, from, to, wholeWord, ignoreDiacritics, wildcards],
  );
  const total = result?.matches.length ?? 0;
  const shown = current < total ? current : 0;

  useEffect(() => {
    if (editor.isDestroyed) return;
    editor.registerPlugin(findHighlightPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(FIND_HIGHLIGHTS); };
  }, [editor]);

  useEffect(() => {
    if (editor.isDestroyed || (result !== null && result.doc !== editor.state.doc)) return;
    editor.view.dispatch(editor.state.tr
      .setMeta(FIND_HIGHLIGHTS, { matches: result?.matches ?? [], active: shown })
      .setMeta("addToHistory", false));
  }, [editor, result, shown]);

  const reset = () => { setCurrent(0); setMessage(""); };
  const show = (index: number) => {
    const match = result?.matches[index];
    setCurrent(index);
    setMessage("");
    if (match && !editor.isDestroyed && result?.doc === editor.state.doc) {
      (match.field ? editor.chain().setNodeSelection(match.from) : editor.chain().setTextSelection({ from: match.from, to: match.to })).scrollIntoView().run();
      revealMatch(editor, match.from, match.field !== undefined);
    }
  };
  const step = (direction: 1 | -1) => {
    const index = stepHit(shown, total, direction);
    if (index >= 0) show(index);
  };
  const apply = (outcome: HostOutcome, count: () => string) => {
    setSaid((n) => n + 1);
    if (!outcome.ok) return setMessage(t.refusal[outcome.reason]);
    editor.view.dispatch(outcome.tr);
    setMessage(count());
  };
  const replaceAt = (index: number) => { if (result) apply(replaceOne(editor.state, result, index, replacement), () => t.replaced(1)); };
  const replaceAll = () => {
    if (!result) return;
    const outcome = replaceEvery(editor.state, result, replacement);
    const kept = result.matches.some((m) => inSourceQuote(result.doc, m));
    apply(outcome, () => `${t.replaced(outcome.ok ? outcome.count : 0)}${kept ? ` ${t.quotesKept}` : ""}${outcome.ok && outcome.kept > 0 ? ` ${t.notesKept}` : ""}`);
  };

  return {
    doc, editable, result, total, shown, message, said, query, replacement, scope, matchCase, wholeWord, ignoreDiacritics, wildcards,
    canReplace: editable && total > 0,
    setQuery: (next: string) => { setQueryState(next); reset(); },
    setReplacement,
    setScope: (next: FindScope) => { setScopeState(next); reset(); },
    setMatchCase: (next: boolean) => { setMatchCaseState(next); setCurrent(0); },
    setWholeWord: (next: boolean) => { setWholeWordState(next); setCurrent(0); },
    setIgnoreDiacritics: (next: boolean) => { setIgnoreDiacriticsState(next); setCurrent(0); },
    setWildcards: (next: boolean) => { setWildcardsState(next); reset(); },
    show, step, replaceAt, replaceShown: () => replaceAt(shown), replaceAll,
  };
}
