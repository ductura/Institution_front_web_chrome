"use client";

// ED-102 (prototype toolbar2.js menu-marks): "Oznake" on the bar lists the marked paragraphs, jumps to one, takes one
// off, and "Označi ovaj odlomak" marks the paragraph at the cursor. Only in this browser, for this work.
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button, Popover } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { MARKER_PALETTE } from "@/components/editor/addons/marker-palette";
import { closeDrawer } from "@/components/editor/layout-prefs/open-panel";
import { useEscLayer } from "@/components/editor/esc-layers";

import { jumpToBlock } from "../right/jump";
import { jumpToMarker, markerHits, type MarkerDirection } from "./marker-jump";
import { markerJumpHr as t } from "./marker-jump.hr";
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

type MarkerNames = { editor: Editor; work: string; selected: string; names: Record<string, string> };
const colourName = (value: string) => MARKER_PALETTE.find(entry => entry.value === value)?.name ?? value;

export function ToolbarBookmarks({ editor, work, toast }: { editor: Editor | null; work: string; toast: (text: string) => void }) {
  const closeOverflow = useContext(CloseToolbarOverflow);
  const anchor = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Unlike paragraph bookmarks these names never leave this toolbar instance.
  const [labels, setLabels] = useState<MarkerNames>();
  useEffect(() => { setLabels(undefined); }, [editor, work]);
  const colours = useMemo(() => {
    if (!open || !editor || editor.isDestroyed) return [];
    return Array.from(markerHits(editor.state), ([value, hits]) => ({ value, count: hits.length }));
  }, [open, editor, work]);
  const active = labels && labels.editor === editor && labels.work === work ? labels : undefined;
  const names: Record<string, string> = active?.names ?? {};
  const colour = colours.find(entry => entry.value === active?.selected)?.value ?? colours[0]?.value;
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
  const jump = (direction: MarkerDirection) => {
    if (!editor || !colour) return;
    setOpen(false);
    closeOverflow?.();
    closeDrawer();
    if (!jumpToMarker(editor, colour, direction)) toast(t.missing);
  };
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
        {colour && editor && (
          <section aria-label={t.title} style={{ padding: "4px 9px 8px", display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 6 }}>
            <h3 className={styles.title} style={{ padding: 0 }}>{t.title}</h3>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span aria-hidden="true" style={{ backgroundColor: colour, width: 18, height: 18, border: "1px solid var(--rule)", borderRadius: 3 }} />
              <select aria-label={t.colour} value={colour} style={{ flex: 1, minWidth: 0, minHeight: "var(--target)", font: "inherit" }}
                onChange={event => setLabels({ editor, work, selected: event.currentTarget.value, names })}>
                {colours.map(({ value, count }) => <option key={value} value={value}>
                  {t.option(names[value]?.trim() || colourName(value), count)}
                </option>)}
              </select>
            </div>
            <label>{t.name}
              <input type="text" autoComplete="off" maxLength={48} value={names[colour] ?? ""} placeholder={colourName(colour)}
                style={{ display: "block", width: "100%", boxSizing: "border-box", minHeight: "var(--target)" }}
                onChange={event => setLabels({ editor, work, selected: colour, names: { ...names, [colour]: event.currentTarget.value } })} />
            </label>
            <small>{t.temporary}</small>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Button tone="quiet" onClick={() => jump("previous")}>{t.previous}</Button>
              <Button tone="quiet" onClick={() => jump("next")}>{t.next}</Button>
            </div>
          </section>
        )}
      </Popover>
    </>
  );
}
