"use client";

// ED-KOMENTAR-UZ-TEKST: each open comment has a small marker in the sheet's margin, level with the marked line, and,
// where there is room right of the sheet, a card level with the marked text (the quoted text, who wrote it, the
// message, "Otvori izvore" and "Prikaži u tekstu"). Cards that would meet are stacked downward. Where there is no
// room (the stage is as wide as the sheet) the cards stay in the Comments panel and the marker opens that comment
// there. The comments, their order and their writing stay in the panel; this only shows them beside the text.
import { Button, cssZoomOf } from "@ductura/ui";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import type { HostSectionContext } from "../../../../../../src/components/editor/EditorPageWork.tsx";
import { requestCommentFocus } from "./comment-card";
import styles from "./comments.module.css";
import { MARGIN_CARD_MIN, marginCardWidth, roomRightOfSheet, shortQuote, stackTops } from "./margin-cards";
import { commentsHr as t } from "./messages.hr";
import type { Comment } from "./model";

type Editor = NonNullable<HostSectionContext["editor"]>;
type Anchor = { readonly id: string; readonly top: number };
type Layout = { readonly sheet: HTMLElement; readonly width: number | null; readonly anchors: readonly Anchor[] };

/** The sheet (the article the text stands on) the editor is in, or null. */
const sheetOf = (editor: Editor): HTMLElement | null => (editor.view.dom as HTMLElement).closest<HTMLElement>("article.sheet");

function sameLayout(a: Layout | null, b: Layout | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.sheet !== b.sheet || a.width !== b.width || a.anchors.length !== b.anchors.length) return false;
  return a.anchors.every((x, i) => x.id === b.anchors[i]!.id && x.top === b.anchors[i]!.top);
}

export function MarginComments({ editor, doc, comments }: { editor: Editor; doc: PmNode | null; comments: readonly Comment[] }) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const cards = useRef(new Map<string, HTMLElement>());

  const measure = useCallback(() => {
    if (editor.isDestroyed) return;
    const sheet = sheetOf(editor);
    if (!sheet || comments.length === 0) { setLayout((was) => (was === null ? was : null)); return; }
    // The card is positioned inside the sheet, so the sheet must be the one its offsets are counted from.
    if (getComputedStyle(sheet).position === "static") sheet.style.position = "relative";
    const zoom = cssZoomOf(sheet);
    const sheetBox = sheet.getBoundingClientRect();
    const stage = sheet.parentElement;
    const stageRight = stage ? stage.getBoundingClientRect().right - 8 : window.innerWidth;
    const room = roomRightOfSheet(sheetBox.right, stageRight) / zoom;
    const anchors: Anchor[] = [];
    for (const c of comments) {
      try {
        const top = Math.round((editor.view.coordsAtPos(c.place.from).top - sheetBox.top) / zoom);
        anchors.push({ id: c.id, top });
      } catch { /* a place the view cannot show gets no marker and no card */ }
    }
    const next: Layout = { sheet, width: marginCardWidth(room), anchors };
    setLayout((was) => (sameLayout(was, next) ? was : next));
  }, [editor, comments]);

  // Once typing pauses (doc) and whenever the comments change.
  useLayoutEffect(() => { measure(); }, [measure, doc]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    const sheet = sheetOf(editor);
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (sheet && watch) { watch.observe(sheet); if (sheet.parentElement) watch.observe(sheet.parentElement); }
    return () => { window.removeEventListener("resize", measure); watch?.disconnect(); };
  }, [editor, measure]);

  // The cards' heights decide the stacking; measured after they are drawn.
  useLayoutEffect(() => {
    const seen = new Map<string, number>();
    for (const [id, el] of cards.current) seen.set(id, el.offsetHeight);
    setHeights((was) => (was.size === seen.size && [...seen].every(([id, h]) => was.get(id) === h) ? was : seen));
  });

  if (!layout) return null;
  const { sheet, width, anchors } = layout;
  const byId = new Map(comments.map((c) => [c.id, c]));
  const tops = stackTops(anchors.map((a) => ({ id: a.id, anchorTop: a.top, height: heights.get(a.id) ?? 0 })));
  const text = (c: Comment) => (doc && !c.place.lost ? shortQuote(doc.textBetween(c.place.from, c.place.to, " ")) : "");

  const show = (c: Comment) => {
    if (editor.isDestroyed) return;
    editor.chain().setTextSelection({ from: c.place.from, to: c.place.to }).scrollIntoView().run();
    editor.view.focus();
  };
  const openMarker = (c: Comment) => {
    const card = cards.current.get(c.id);
    if (width !== null && card) { card.scrollIntoView({ block: "nearest" }); card.focus(); return; }
    requestPanel("comments");
    requestCommentFocus(c.place.from);
  };

  return createPortal(<>
    {anchors.map((a) => {
      const c = byId.get(a.id);
      if (!c) return null;
      return (
        <button key={`m-${a.id}`} type="button" className={styles.marginMarker} style={{ top: a.top }}
          aria-label={t.margin.marker} title={t.margin.marker} data-comment-marker={a.id} onClick={() => openMarker(c)}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
            <path d="M2 2.5h10v7H6.5L3.5 12V9.5H2z" />
          </svg>
        </button>
      );
    })}
    {width !== null && anchors.map((a) => {
      const c = byId.get(a.id);
      if (!c) return null;
      const quote = text(c);
      return (
        <aside key={`c-${a.id}`} ref={(el) => { if (el) cards.current.set(a.id, el); else cards.current.delete(a.id); }} tabIndex={-1}
          className={styles.marginCard} style={{ top: tops.get(a.id) ?? a.top, width, minWidth: MARGIN_CARD_MIN }}
          aria-label={t.margin.cardLabel} data-margin-comment={a.id}>
          {quote !== "" && <p className={styles.marginQuote} aria-label={t.margin.quoteLabel}>„{quote}”</p>}
          <p className={styles.marginWho}><b>{t.card.who[c.role]}</b></p>
          <p className={styles.marginText}>{c.text}</p>
          <div className={styles.marginActions}>
            <Button tone="secondary" size="dense" onClick={() => requestPanel("sources")}>{t.margin.openSources}</Button>
            <Button tone="secondary" size="dense" onClick={() => show(c)}>{t.margin.showInText}</Button>
          </div>
        </aside>
      );
    })}
  </>, sheet);
}
