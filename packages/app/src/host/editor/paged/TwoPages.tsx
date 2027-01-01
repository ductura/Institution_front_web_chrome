"use client";

// ED-POB-70: two sheets side by side, read-only. One text field cannot flow into two columns, so each page is a copy of the
// live sheet clipped to the page's height, cut at the same measured gaps. The editor stays mounted underneath and untouched:
// cursor, undo and unsaved text are as they were. A click on a page is the only thing that moves the cursor.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { cssZoomOf } from "@ductura/ui";
import { LONG_CHAPTER_MIN_BLOCKS } from "../../../../../editor-core/src/editor/long-chapter-window";
import { GAP_CLASS } from "./block-measure";
import { pagedHr } from "./messages.hr";
import styles from "./TwoPages.module.css";

/** The narrowest window that offers the view. */
export const TWO_PAGES_MIN_WIDTH = 1250;

export type Slice = { top: number; height: number };

/** The pages of a sheet `height` high whose bands (the ground between two sheets) stand at `bands`, in the sheet's own pixels. */
export function pageSlices(height: number, bands: readonly { top: number; bottom: number }[]): Slice[] {
  const slices: Slice[] = [];
  let top = 0;
  for (const band of bands) {
    slices.push({ top, height: band.top - top });
    top = band.bottom;
  }
  slices.push({ top, height: height - top });
  return slices.filter((s) => s.height > 1);
}

/** Ids stay (the order of the sheet's parts hangs on them); the live sheet comes first, so it is still the one found by id. */
function copyOf(article: HTMLElement): HTMLElement {
  const copy = article.cloneNode(true) as HTMLElement;
  for (const el of [copy, ...copy.querySelectorAll("[contenteditable], [data-testid]")]) {
    for (const name of ["contenteditable", "data-testid"]) el.removeAttribute(name);
  }
  return copy;
}

type Sheet = { copy: HTMLElement; width: number; slices: Slice[]; page: number; full: number };

function snapshot(editor: Editor): Sheet | null {
  const article = editor.view.dom.closest("article");
  if (!article) return null;
  // A long chapter draws only what is near the screen; its own print listeners draw the rest, for as long as the copy takes.
  const long = editor.state.doc.childCount >= LONG_CHAPTER_MIN_BLOCKS;
  if (long) window.dispatchEvent(new Event("beforeprint"));
  try {
    const zoom = cssZoomOf(article) || 1;
    const sheet = article.getBoundingClientRect();
    const bands = [...article.querySelectorAll(`.${GAP_CLASS}__g`)].map((g) => g.getBoundingClientRect()).filter((r) => r.height > 0)
      .map((r) => ({ top: (r.top - sheet.top) / zoom, bottom: (r.bottom - sheet.top) / zoom }));
    const slices = pageSlices(sheet.height / zoom, bands);
    const port = article.closest("[data-work-scroll]")?.getBoundingClientRect();
    const read = port ? (port.top + port.height / 3 - sheet.top) / zoom : 0;
    const copy = copyOf(article);
    return { copy, width: sheet.width / zoom, slices, page: Math.max(0, slices.filter((s) => s.top <= read).length - 1),
      full: Math.max(0, ...slices.map((s) => s.height)) };
  } finally {
    if (long) window.dispatchEvent(new Event("afterprint"));
  }
}

/** One page: the copy is drawn only while the page is near the screen. */
function Page({ sheet, index, scale, onPick }: { sheet: Sheet; index: number; scale: number; onPick: (x: number, y: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const slice = sheet.slices[index]!;
  useEffect(() => {
    const host = box.current!;
    const draw = (near: boolean) => {
      if (!near) return host.replaceChildren();
      if (host.firstChild) return;
      const window_ = document.createElement("main");
      window_.className = styles.window!;
      // The sheet's margins and type come from rules for a sheet right in the stage, a `main`.
      // The box is inert, so this `main` is no landmark.
      window_.setAttribute("data-work-scroll", "");
      window_.style.cssText = `padding:0;margin:0;width:${sheet.width}px;height:${slice.height}px;transform:scale(${scale})`;
      const copy = sheet.copy.cloneNode(true) as HTMLElement;
      copy.style.cssText += `;width:${sheet.width}px;margin:0;transform:translateY(${-slice.top}px)`;
      window_.append(copy);
      host.append(window_);
    };
    host.replaceChildren();
    if (typeof IntersectionObserver === "undefined") return draw(true);
    const seen = new IntersectionObserver((entries) => draw(entries.at(-1)!.isIntersecting), { rootMargin: "100% 0px" });
    seen.observe(host);
    return () => seen.disconnect();
  }, [sheet, slice, scale]);
  return (
    <figure className={styles.page}>
      <div ref={box} inert className={styles.paper} style={{ width: sheet.width * scale, height: sheet.full * scale }} />
      <button type="button" className={styles.pick} aria-label={pagedHr.twoPagesPage(index + 1)} style={{ height: sheet.full * scale }}
        onClick={(e) => {
          const at = e.currentTarget.getBoundingClientRect();
          const zoom = cssZoomOf(e.currentTarget) || 1;
          onPick((e.clientX - at.left) / zoom / scale, slice.top + Math.min(slice.height - 1, (e.clientY - at.top) / zoom / scale));
        }} />
      <figcaption>{index + 1}</figcaption>
    </figure>
  );
}

/** Puts the cursor at the point `x`, `y` of the live sheet and brings it on screen. */
function putCursor(editor: Editor, x: number, y: number) {
  const article = editor.view.dom.closest("article");
  if (!article) return;
  const zoom = cssZoomOf(article) || 1;
  const port = article.closest<HTMLElement>("[data-work-scroll]");
  if (port) port.scrollTop += (article.getBoundingClientRect().top + y * zoom - port.getBoundingClientRect().top) / zoom - port.clientHeight / 3;
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const sheet = article.getBoundingClientRect();
    const found = editor.view.posAtCoords({ top: sheet.top + y * zoom, left: sheet.left + x * zoom });
    if (found) editor.commands.setTextSelection(found.pos);
    editor.view.focus();
  });
}

export function TwoPages({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Taken once: nothing can be typed while the view is open.
  const [sheet] = useState(() => snapshot(editor));
  const [scale, setScale] = useState(0);
  const host = editor.view.dom.closest("article")?.parentElement;

  useEffect(() => {
    const d = dialog.current;
    if (!d || !sheet) return;
    if (d.showModal) d.showModal(); else d.open = true;
    const fit = () => setScale(Math.min(1, Math.max(0.1, (d.clientWidth - 72) / (2 * sheet.width || 1))));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [sheet]);

  // The page that was on the screen comes first.
  const fitted = scale > 0;
  useEffect(() => {
    const d = dialog.current;
    const page = d?.querySelectorAll<HTMLElement>("figure")[sheet?.page ?? 0];
    if (d && page && fitted) d.scrollTop = page.offsetTop - (d.querySelector("header")?.offsetHeight ?? 0);
  }, [sheet, fitted]);

  if (!sheet || !host) return null;
  // Closed before the editor takes the focus: under a modal dialog it cannot.
  const leave = () => { dialog.current?.close?.(); onClose(); };
  const close = () => { leave(); editor.view.focus(); };
  return createPortal(
    <dialog ref={dialog} className={styles.view} aria-label={pagedHr.twoPages} onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => { e.preventDefault(); close(); }}>
      <header className={styles.bar}>
        <span>{pagedHr.twoPagesNote}</span>
        <button type="button" onClick={close}>{pagedHr.twoPagesBack}</button>
      </header>
      <div className={styles.pages}>
        {fitted && sheet.slices.map((_, i) => (
          <Page key={i} sheet={sheet} index={i} scale={scale} onPick={(x, y) => { leave(); putCursor(editor, x, y); }} />
        ))}
      </div>
    </dialog>,
    host,
  );
}
