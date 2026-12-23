"use client";

// ED-102 (prototype toolbar2.js menu-marks): "Oznake" on the bar lists the marked paragraphs, jumps to one, takes one
// off, and "Označi ovaj odlomak" marks the paragraph at the cursor. Only in this browser, for this work.
import { useContext, useEffect, useRef, useState } from "react";
import { Button, Popover } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useEscLayer } from "@/components/editor/esc-layers";

import { jumpToBlock } from "../right/jump";
import { BOOKMARK_VIEW, bookmarkPlugin } from "./bookmark-decorations";
import { addBookmark, loadBookmarks, placeBookmarks, removeBookmark, saveBookmarks, type Bookmark } from "./bookmarks";
import { useToolbarActionRequest } from "./palette-request";
import { CloseToolbarOverflow } from "./ToolbarBehaviour";
import { anchorBox } from "./toolbar-fit";
import { toolbarBehaviourHr as hr } from "./messages.hr";
import styles from "./ToolbarBookmarks.module.css";

const store = (): Storage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };
const newId = () => `mk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const NO_MARKS: readonly Bookmark[] = [];

/** Marks the paragraph at the cursor; says how it went. */
export function markHere(editor: Editor | null, marks: readonly Bookmark[]): { marks: Bookmark[]; text: string } {
  if (!editor || editor.isDestroyed) return { marks: [...marks], text: hr.markNone };
  const done = addBookmark(marks, editor.state.doc, editor.state.selection.from, newId());
  return { marks: done.marks, text: done.result === "added" ? hr.markAdded : done.result === "already" ? hr.markAlready : hr.markNone };
}

export function ToolbarBookmarks({ editor, work, toast }: { editor: Editor | null; work: string; toast: (text: string) => void }) {
  const closeOverflow = useContext(CloseToolbarOverflow);
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [viaMore, setViaMore] = useState(false);
  useEscLayer(open, () => setOpen(false), { popover: true, returnTo: () => anchor.current });
  const [saved, setSaved] = useState<{ work: string; marks: Bookmark[] }>();
  const [flashing, setFlashing] = useState<{ work: string; id: string } | null>(null);
  const marks = saved?.work === work ? saved.marks : NO_MARKS;
  // Read after mount, so the server's markup and the first client render agree.
  useEffect(() => { setSaved({ work, marks: loadBookmarks(work, store()) }); }, [work]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(bookmarkPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(BOOKMARK_VIEW); };
  }, [editor]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(BOOKMARK_VIEW, {
      marks, flashing: flashing?.work === work ? flashing.id : undefined,
    }).setMeta("addToHistory", false));
  }, [editor, marks, flashing, work]);
  useEffect(() => {
    if (!flashing) return;
    const timer = setTimeout(() => setFlashing(null), 1700);
    return () => clearTimeout(timer);
  }, [flashing]);

  const keep = (marks: Bookmark[]) => { setSaved({ work, marks }); saveBookmarks(work, marks, store()); };
  const mark = () => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    const done = markHere(editor, marks);
    keep(done.marks);
    toast(done.text);
    editor.view.focus();
  };
  // "Označi mjesto" in Svi alati marks in one step, as the sample does; the text is never touched.
  useToolbarActionRequest("bookmark", mark, !!editor?.isEditable);
  const placed = open && editor && !editor.isDestroyed ? placeBookmarks(marks, editor.state.doc) : [];
  const go = (mark: Bookmark) => {
    setOpen(false);
    if (!editor || editor.isDestroyed) return;
    const [target] = placeBookmarks([mark], editor.state.doc);
    if (!target) return;
    closeOverflow?.();
    if (jumpToBlock(editor, target.pos)) setFlashing({ work, id: mark.id });
  };

  return (
    <>
      <Button ref={anchor} tone="quiet" data-tool="marks" aria-haspopup="dialog" aria-expanded={open} title={hr.marksTip}
        onClick={(e) => { setViaMore(e.currentTarget.hasAttribute("data-folded")); setOpen((o) => !o); }}>{hr.marks}</Button>
      {/* Opened from Više while the button is folded into it: the list opens under Više. */}
      <Popover open={open} anchor={anchor} getAnchorRect={viaMore ? () => anchorBox(anchor.current ?? document.body) : undefined}
        label={hr.marks} onClose={() => setOpen(false)}>
        <h3 className={styles.title}>{hr.marks}</h3>
        <Button className={styles.item} tone="quiet" disabled={!editor?.isEditable} onClick={() => { setOpen(false); mark(); }}><span>{hr.markAdd}</span><small>{hr.markAddNote}</small></Button>
        {placed.length ? (
          <ul className={styles.list}>{placed.map((m) => (
            <li key={m.id}>
              <Button className={styles.item} tone="quiet" onClick={() => go(m)}>
                <span>{m.label || hr.markEmptyParagraph}</span><small>{m.where || hr.markStart}</small>
              </Button>
              <Button className={styles.remove} tone="quiet" aria-label={hr.markRemove} title={hr.markRemove} onClick={() => {
                keep(removeBookmark(marks, m.id));
                setOpen(false);
                anchor.current?.focus();
              }}>✕</Button>
            </li>
          ))}</ul>
        ) : <p className={styles.empty}>{hr.marksEmpty}</p>}
      </Popover>
    </>
  );
}
