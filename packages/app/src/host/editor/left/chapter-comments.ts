"use client";

// Sample workspace.js `renderLeft` (`linked`): a chapter row counts the open comments that stand on its text,
// under the heading they lie below. The list is the one the Mentor tab already read (the work page's feed);
// each place is found again in the text as it is now. Without that list the row counts none.
import type { Node as PmNode } from "@tiptap/pm/model";
import { useSyncExternalStore } from "react";

import { anchorRange } from "../../../../../editor-core/src/editor/comment-anchor.ts";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import type { PanelSnapshot, StudentFeed } from "../comments/student-feed";
import { useWorkSnapshot } from "./use-left";

/** Open comments on the text per heading id: a general, settled or lost comment, or one not found in the text, counts nowhere. */
export function openCommentsByHeading(doc: PmNode, snapshot: PanelSnapshot | null): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  if (!snapshot || snapshot.load.kind !== "ready") return counts;
  const froms: number[] = [];
  for (const c of snapshot.load.comments) {
    if (c.resolved || c.general || c.place.lost) continue;
    const anchor = snapshot.anchorOf(c.place);
    const range = anchor ? anchorRange(doc, anchor) : null;
    if (range) froms.push(range.from);
  }
  if (froms.length === 0) return counts;
  const headings: { id: string; pos: number }[] = [];
  doc.forEach((node, pos) => {
    const id = node.attrs[NODE_ID_ATTRIBUTE];
    if (node.type.name === "heading" && typeof id === "string") headings.push({ id, pos });
  });
  for (const from of froms) {
    let under: string | null = null;
    for (const h of headings) { if (h.pos <= from) under = h.id; else break; }
    if (under) counts.set(under, (counts.get(under) ?? 0) + 1);
  }
  return counts;
}

const NO_FEED = () => () => {};
const NO_SNAPSHOT = () => null;

/** The open comments on one chapter's text; 0 without the feed or before the list is read. */
export function useChapterComments(feed: StudentFeed | undefined, headingId: string): number {
  const snapshot = useSyncExternalStore(feed?.subscribe ?? NO_FEED, feed?.snapshot ?? NO_SNAPSHOT, NO_SNAPSHOT);
  const editor = useLocalEditorIfAny();
  useWorkSnapshot(); // read again after each settled change of the text
  if (!editor || editor.isDestroyed) return 0;
  return openCommentsByHeading(editor.state.doc, snapshot).get(headingId) ?? 0;
}
