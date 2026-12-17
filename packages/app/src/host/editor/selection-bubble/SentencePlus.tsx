"use client";

// ED-ODABIR-KRATKI: after a click that leaves only a caret in a sentence, a round plus stands in the right margin at
// the caret's line (prototype #quick, "Komentiraj cijelu rečenicu"). Resting the pointer on it (or focusing it) shades
// the sentence; pressing it selects the sentence and opens a comment on it. Typing, a selection made by hand, an empty
// paragraph or a caret between sentences take it away. It never changes the text itself.
import "./sentence-preview.css";

import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { cssZoomOf } from "@ductura/ui";
import { selectionBubbleHr as t } from "./messages.hr";
import { useSelectionActions } from "./selection-actions";
import { selectUnit, unitRange, type Span } from "./selection-unit";
import styles from "./SelectionBubble.module.css";

type Props = { editor: Editor; workId: string; version: number | undefined };
type Spot = { readonly left: number; readonly top: number };

const HIGHLIGHT = "ductura-sentence-preview";
const SIZE = 40;
const GAP = 10;

type Highlights = { set(name: string, value: unknown): void; delete(name: string): void };
const highlights = (): Highlights | null => (globalThis.CSS as { highlights?: Highlights } | undefined)?.highlights ?? null;
// Typed as maybe missing: older browsers and jsdom have no Highlight.
const HighlightCtor: (new (...r: Range[]) => unknown) | undefined = globalThis.Highlight;

/** Shades `span` in the text where the browser can (CSS Custom Highlight API); elsewhere it shows nothing. */
function preview(editor: Editor, span: Span | null) {
  const registry = highlights();
  if (registry === null || HighlightCtor === undefined) return;
  if (span === null || editor.isDestroyed) return registry.delete(HIGHLIGHT);
  try {
    const a = editor.view.domAtPos(span.from);
    const b = editor.view.domAtPos(span.to);
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    registry.set(HIGHLIGHT, new HighlightCtor(range));
  } catch {
    registry.delete(HIGHLIGHT);
  }
}

/** Where the plus stands: beside the sheet's right edge at the caret's line, inside the window. */
function spotOf(editor: Editor, zoom: number): Spot | null {
  try {
    const caret = editor.view.coordsAtPos(editor.state.selection.head);
    const sheet = editor.view.dom.getBoundingClientRect();
    const line = (caret.top + caret.bottom) / 2 / zoom;
    const left = Math.min(sheet.right / zoom + GAP, window.innerWidth / zoom - SIZE - 4);
    return { left, ["top"]: line - SIZE / 2 };
  } catch {
    return null;
  }
}

export function SentencePlus({ editor, workId, version }: Props) {
  const run = useSelectionActions(editor, workId, version);
  const [spot, setSpot] = useState<Spot | null>(null);

  const offer = useCallback(() => {
    const ok = !editor.isDestroyed && editor.isEditable && editor.view.hasFocus() && editor.state.selection.empty
      && unitRange(editor.state, "sentence") !== null;
    // The plus lives in body, so its left and top are in body's CSS px (ED-TECNA-LJESTVICA), like the bubble.
    setSpot(ok ? spotOf(editor, cssZoomOf(document.body)) : null);
  }, [editor]);

  useEffect(() => {
    const dom = editor.view.dom;
    let ready = false;
    const away = () => { ready = false; setSpot(null); preview(editor, null); };
    // Only a click that leaves a caret offers the sentence; the selection settles after the release.
    const release = () => { setTimeout(() => { ready = editor.state.selection.empty; if (ready) offer(); else away(); }, 0); };
    const moved = () => { if (!ready || !editor.state.selection.empty) away(); else offer(); };
    const blur = ({ event }: { event: FocusEvent }) => {
      if (event.relatedTarget instanceof Element && event.relatedTarget.closest("[data-sentence-plus]")) return;
      away();
    };
    dom.addEventListener("pointerup", release);
    // Tab must reach the plus by keyboard, so it does not take it away; typing does.
    const key = (event: KeyboardEvent) => { if (event.key !== "Tab") away(); };
    dom.addEventListener("keydown", key);
    editor.on("selectionUpdate", moved);
    editor.on("blur", blur);
    window.addEventListener("resize", away);
    document.addEventListener("scroll", away, true);
    return () => {
      dom.removeEventListener("pointerup", release);
      dom.removeEventListener("keydown", key);
      editor.off("selectionUpdate", moved);
      editor.off("blur", blur);
      window.removeEventListener("resize", away);
      document.removeEventListener("scroll", away, true);
      preview(editor, null);
    };
  }, [editor, offer]);

  if (spot === null) return null;
  const show = () => preview(editor, unitRange(editor.state, "sentence"));
  const hide = () => preview(editor, null);
  return createPortal(
    <button type="button" className={styles.plus} data-sentence-plus="" aria-label={t.sentencePlus} title={t.sentencePlus}
      style={{ left: `${spot.left}px`, ["top"]: `${spot.top}px` }}
      onMouseDown={(event) => event.preventDefault()}
      onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}
      onClick={() => {
        hide();
        setSpot(null);
        if (selectUnit(editor, "sentence")) run("comment");
      }}>
      {/* A rounded speech bubble with its tail low on the left, and a plus in its middle: "comment on this sentence". */}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7.5 3.75h9a4.25 4.25 0 0 1 4.25 4.25v5a4.25 4.25 0 0 1-4.25 4.25h-5.2l-4.1 3.2a.5.5 0 0 1-.8-.4v-2.9A4.25 4.25 0 0 1 3.25 13V8A4.25 4.25 0 0 1 7.5 3.75z" />
        <path d="M12 7.6v5.8M9.1 10.5h5.8" />
      </svg>
    </button>,
    document.body,
  );
}
