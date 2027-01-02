"use client";

// IDE-R13: citations, places left for review and open comments beside the words of the status bar. Read once typing
// pauses; a button opens the panel that lists what it counts. Nothing here changes the text.
import type { Editor } from "@tiptap/core";
import { memo } from "react";

import packageStyles from "../../../../../../src/components/editor/PackageBar.module.css";
import { reviewPlaces } from "../../../../../../src/components/editor/citations/review-places.ts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import type { PanelGroup } from "../../../../../../src/components/editor/layout-prefs/preferences.ts";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { commentHighlightKey } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { statusHostHr } from "./messages.hr.ts";
import { citedOn } from "../../../../../editor-core/src/document/citation/cited-on.ts";

export type BarCounts = { readonly cites: number; readonly holes: number; readonly comments: number };

// Cursor and highlight transactions reuse the immutable document. Comments can change independently.
type Doc = Editor["state"]["doc"];
const citations = new WeakMap<Doc, number>();
function citationCount(doc: Doc): number {
  const cached = citations.get(doc);
  if (cached !== undefined) return cached;
  let cites = 0;
  doc.descendants((node) => {
    cites += citedOn(node).length;
    return true;
  });
  citations.set(doc, cites);
  return cites;
}

export function barCounts({ state }: Editor): BarCounts {
  return { cites: citationCount(state.doc), holes: reviewPlaces(state.doc).length, comments: commentHighlightKey.getState(state)?.find().length ?? 0 };
}

const t = statusHostHr.counts;
/** Lucide (ISC): quote, flag, message square. */
const ITEMS: readonly { key: keyof BarCounts; panel: PanelGroup; icon: readonly string[] }[] = [
  { key: "cites", panel: "sources", icon: ["M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z", "M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"] },
  { key: "holes", panel: "review", icon: ["M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z", "M4 22v-7"] },
  { key: "comments", panel: "comments", icon: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"] },
];

export const StatusCounts = memo(function StatusCounts({ editor }: { editor: Editor | null }) {
  // Start with a fresh read on editor replacement, before the next effect or transaction.
  return editor && !editor.isDestroyed ? <LiveCounts key={editor.instanceId} editor={editor} /> : null;
});

function LiveCounts({ editor }: { editor: Editor }) {
  const counts = useEditorRead<BarCounts | null>(editor, barCounts, null);
  if (!counts) return null;
  return <>{ITEMS.map((item) => <CountButton key={item.key} item={item} n={counts[item.key]} />)}</>;
}

// The item definitions are stable. Typing a review mark changes only its own button.
const CountButton = memo(function CountButton({ item, n }: { item: (typeof ITEMS)[number]; n: number }) {
  const { key, panel, icon } = item;
  const word = t[key](n);
  const label = `${n} ${word}, ${t.open[key]}`;
  return (
    <button type="button" className={packageStyles.stat} data-status-count={key}
      title={label} aria-label={label} onClick={() => requestPanel(panel)}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {icon.map((d) => <path key={d} d={d} />)}
      </svg>
      <span>{n}<span className={packageStyles.countWord}> {word}</span></span>
    </button>
  );
});
