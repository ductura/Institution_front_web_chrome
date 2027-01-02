// ED-133 (prototype pages.js): while "List podijeljen na stranice" is on, the sheet takes the faculty's
// font, size and spacing and is cut into pages measured in the browser. Re-measured after every change of
// the text and of the window. Nothing is saved but the choice; the document never changes.
// ED-PIKSEL: as the prototype's `#sheet.pg`, the sheet's padding IS the page's margins, so one centimetre is the sheet's width
// over the 21 cm of an A4 page; the geometry is set as `--pg-*` on the sheet (`article[data-paged]`) and the look follows from
// those (Paged.module.css, shell/prototype-look.css).
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";

import { CoverPage } from "@/components/editor/pages/CoverPage";
import { FacultyCoverPage } from "./FacultyCoverPage";
import { buildCover, type Cover, type CoverWork } from "@/components/editor/pages/cover";
import { readCover } from "@/components/editor/pages/cover-v4";
import type { PageFormat } from "@/components/editor/pages/page-format";

import { cssZoomOf } from "@ductura/ui";
import { HostContext } from "../../context";
import { longChapterKey } from "../../../../../editor-core/src/editor/long-chapter-window";
import { useAssignmentNotice } from "../assistant-rules/assistant-rules";
import { coverFactsOf, withCoverFacts } from "./cover-facts";
import { withoutCuts } from "./block-measure";
import { pageBreaks, reflowsOnPhone, type PageView } from "./paged";
import { drawsReckoned, measureBlocks, PAGED_KEY, pagedPlugin, pageNumbers, showPages, type Drawn } from "./paged-plugin";
import { PageBand } from "./PageBand";
import { gutterCm, runningPages, sectionHeadings, type RunningText } from "./running-pages";
import { clearSheetGeometry, markSheet, setPhoneSides, setSheetGeometry } from "./sheet-geometry";
import { coverNoteOf, facultyCoverOf, useTitlePage, withTitlePageValues } from "./title-page";
import styles from "./Paged.module.css";

const WAIT_MS = 250;

/** Where the title page goes: a host first in the sheet, above the title and the contents (prototype pages.js `coverBox`). */
function coverHostOf(sheet: HTMLElement): HTMLElement {
  const host = document.createElement("div");
  host.dataset.pagedCover = "";
  sheet.prepend(host);
  return host;
}

/** The sheet around the text. */
const sheetOf = (dom: HTMLElement) => dom.closest<HTMLElement>("article");

/** The work's title as the sheet shows it; the document's own headings are sections, not the work's name. */
const sheetTitleOf = (sheet: HTMLElement) => sheet.querySelector(":scope > h1")?.textContent ?? "";

/** The title page from what the work keeps (a v4 sheet's study, place and date); none kept, the general values. */
export function pagedCover(editor: Pick<Editor, "schema" | "state">, work: CoverWork, now: Date): Cover {
  const kept = readCover(editor) ?? {};
  // The document keeps no student name (CoverV4 is study, place and date), so the cover shows the
  // general placeholder rather than an invented name; the kind reads "Seminarski rad" until the work says otherwise.
  return buildCover(kept, { ...work, kind: work.kind?.trim() ? work.kind : "Seminarski rad" }, now);
}

export function sheetLabels(mode: PageView, format: PageFormat, pages: number, intro: number | undefined, contents: boolean) {
  return pageNumbers(pages, intro, format, mode === "a4", contents);
}

/** Canvas decoding and table layout can finish without a document transaction.
 * Observe only those top-level blocks: measuring the gaps themselves would trigger another draw. */
export function watchMedia(dom: HTMLElement, changed: () => void) {
  if (typeof ResizeObserver === "undefined") return () => {};
  const resize = new ResizeObserver(changed);
  const media = (node: Node): node is HTMLElement => node instanceof HTMLElement && node.matches('figure[data-image], [data-atom="table"]');
  const added = (node: Node) => { if (media(node)) resize.observe(node); };
  dom.childNodes.forEach(added);
  const children = new MutationObserver((records) => {
    for (const record of records) {
      record.removedNodes.forEach((node) => { if (media(node)) resize.unobserve(node); });
      record.addedNodes.forEach(added);
    }
  });
  children.observe(dom, { childList: true });
  return () => { children.disconnect(); resize.disconnect(); };
}

/** Moves the port by what the text moved, at once: the port scrolls smoothly, and a slow slide would lose the place again. */
function hold(port: HTMLElement, delta: number) {
  if (Math.abs(delta) > 0.5) port.scrollBy({ top: delta / (cssZoomOf(port) || 1), behavior: "instant" });
}

/** Before zoom changes the line wrapping, remember a visible caret or a point in the text
 * being read. Adjust only this scrollport after pagination. Do not move the selection. */
export function zoomAnchor(view: Editor["view"], port: HTMLElement) {
  const box = port.getBoundingClientRect();
  const text = view.dom.getBoundingClientRect();
  const visibleTop = Math.max(box.top, text.top);
  const bottom = Math.min(box.bottom, text.bottom);
  const left = Math.max(box.left, text.left);
  const right = Math.min(box.right, text.right);
  if (bottom <= visibleTop || right <= left || view.composing) return;
  const { doc, selection } = view.state;
  const caret = view.hasFocus() ? view.coordsAtPos(selection.head) : null;
  const atCaret = caret && caret.bottom > visibleTop && caret.top < bottom;
  if (!atCaret && port.scrollTop === 0) return;
  const pos = atCaret ? selection.head : view.posAtCoords({ top: (visibleTop + bottom) / 2, left: (left + right) / 2 })?.pos;
  if (pos === undefined) return;
  const y = view.coordsAtPos(pos).top - box.top;
  return () => {
    if (view.isDestroyed || view.composing || view.state.doc !== doc || !selection.eq(view.state.selection)) return;
    const delta = view.coordsAtPos(pos).top - port.getBoundingClientRect().top - y;
    hold(port, delta);
  };
}

/** What stands closest to the middle of the port. The middle itself can be the bare sheet between two parts, which holds nothing. */
function nearMiddle(text: Element, port: HTMLElement, box: DOMRect): Element | null {
  const middle = (box.top + box.bottom) / 2;
  for (let away = 0; middle + away < box.bottom; away += 8) {
    for (const y of away === 0 ? [middle] : [middle - away, middle + away]) {
      const at = port.ownerDocument.elementFromPoint?.((box.left + box.right) / 2, y);
      if (at && port.contains(at) && !at.contains(text)) return at;
    }
  }
  return null;
}

/** A new width (a turned phone) draws the pages again a moment later. Whatever the reader has in front of them must stay
 * there, or a tap on the notes under the text lands on an empty page. The caret and the text go first; what stands
 * outside the text (the notes, the literature, the title page) is held by its own element. */
export function widthAnchor(view: Editor["view"], port: HTMLElement) {
  const box = port.getBoundingClientRect();
  const seen = view.hasFocus() || port.scrollTop === 0 ? null : nearMiddle(view.dom, port, box);
  if (!seen || view.dom.contains(seen)) return zoomAnchor(view, port);
  const y = seen.getBoundingClientRect().top - box.top;
  return () => {
    if (!seen.isConnected) return;
    const delta = seen.getBoundingClientRect().top - port.getBoundingClientRect().top - y;
    hold(port, delta);
  };
}

/** Lays the pages over the sheet of the given editor; draws nothing itself. */
export function PagedSheet({ editor, format, mode, toc, zoom, assignmentId, titlePageTemplateId, titlePage: drawsTitlePage = true }: {
  editor: Editor | null; format: PageFormat; mode: PageView; toc: boolean; zoom: number; assignmentId?: string;
  /** The faculty's title-page template; null without one, undefined while the rules are read. */
  titlePageTemplateId?: string | null;
  /** False for a text with no assignment: no faculty, kind or author is known for a title page, so the sheet keeps its own title. */
  titlePage?: boolean;
}) {
  const host = useContext(HostContext);
  const notice = useAssignmentNotice(assignmentId ?? "");
  const facts = coverFactsOf(host, notice);
  const titlePage = useTitlePage(mode === "a4" ? assignmentId : undefined, titlePageTemplateId);
  // The title page above the first page; null while the pages are not drawn.
  const [cover, setCover] = useState<{ host: HTMLElement; data: Cover; typedDate: string | undefined } | null>(null);
  // The head of the first page of the text, which follows the title page.
  const [firstHead, setFirstHead] = useState<RunningText | null>(null);

  const measureNow = useRef<(() => void) | undefined>(undefined);
  const previousZoom = useRef(zoom);
  const restore = useRef<(() => void) | null | undefined>(undefined);
  // StudentToolbar applies the text size in a passive effect. Read the old line before
  // that change, then measure the new geometry without unmounting the cover or plugin.
  useLayoutEffect(() => {
    const changed = previousZoom.current !== zoom;
    previousZoom.current = zoom;
    restore.current = changed ? null : undefined;
    if (!changed || !editor || editor.isDestroyed) return;
    const port = editor.view.dom.closest<HTMLElement>("[data-work-scroll]");
    if (port) restore.current = zoomAnchor(editor.view, port) ?? null;
  }, [editor, zoom]);
  // Before the pages are measured, and in every view of the sheet (table-sheet.css draws it).
  useLayoutEffect(() => {
    const sheet = editor && !editor.isDestroyed ? sheetOf(editor.view.dom as HTMLElement) : null;
    if (!sheet) return;
    if (format.captions?.table === "below") sheet.dataset.tableTitle = "below";
    if (format.captions?.figure === "above") sheet.dataset.figureTitle = "above";
    if (format.captions?.tableLines === "three") sheet.dataset.tableLines = "three";
    return () => { delete sheet.dataset.tableTitle; delete sheet.dataset.figureTitle; delete sheet.dataset.tableLines; };
  }, [editor, format.captions?.table, format.captions?.figure, format.captions?.tableLines]);
  useEffect(() => {
    if (mode === "continuous" || !editor || editor.isDestroyed) return;
    const view = editor.view;
    const dom = view.dom as HTMLElement;
    const sheet = sheetOf(dom);
    if (!sheet) return;
    const align: Drawn["align"] = format.numberPosition;
    editor.registerPlugin(pagedPlugin());
    const host = coverHostOf(sheet);
    let edited = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const draw = (drawn: Drawn) => {
      const changed = edited;
      edited = false;
      if (editor.isDestroyed) return;
      showPages(view, drawn, { typed: changed, contents: toc });
    };
    const plain = () => { clearSheetGeometry(sheet); delete sheet.dataset.cover; };
    let disposed = false;
    let measuredWidth = 0;
    const measure = () => {
      if (disposed || editor.isDestroyed || view.composing) return;
      const a4 = mode === "a4" && !reflowsOnPhone(window.innerWidth);
      markSheet(sheet, a4);
      // The title page names the work, so the sheet does not draw its own header under it.
      const hasCover = mode === "a4" && drawsTitlePage;
      if (hasCover) sheet.dataset.cover = "";
      else delete sheet.dataset.cover;
      const headings = sectionHeadings(view.state.doc);
      const gutter = gutterCm(headings);
      const page = gutter ? { ...format, margins: { ...format.margins, left: format.margins.left + gutter } } : format;
      const geometry = setSheetGeometry(sheet, page, a4, sheet.clientWidth, hasCover ? dom : undefined);
      if (!geometry) { plain(); return; }
      const { height, margin } = geometry;
      measuredWidth = geometry.width;
      if (hasCover) {
        setCover({ host, typedDate: readCover(editor)?.date, data: pagedCover(editor, { title: sheetTitleOf(sheet), unit: format.unit }, new Date()) });
      } else setCover(null);
      const paper = sheet.getBoundingClientRect();
      const text = dom.getBoundingClientRect();
      const scale = cssZoomOf(dom) || 1;
      if (!a4) setPhoneSides(sheet, dom);
      // A cover or generated contents is outside ProseMirror. Only include the height
      // actually preceding the body on the first text page (a notice; title and byline without a title page).
      const contents = sheet.querySelector("[data-sheet-toc]");
      const firstTop = contents?.nextElementSibling?.getBoundingClientRect().bottom ??
        (mode === "a4" ? host.getBoundingClientRect().bottom : paper.top + margin * scale);
      const firstUsed = Math.max(0, (text.top - firstTop) / scale);
      const pages = withoutCuts(sheet, () => pageBreaks(measureBlocks(view), height, { firstUsed, fromIntro: format.numberStart === "intro" }));
      const numbers = sheetLabels(mode, format, pages.pages, pages.introPage, !!contents);
      const sections = mode === "a4" ? runningPages(headings, { ...pages, labels: numbers.labels }, Number(hasCover) + Number(!!contents)) : null;
      setFirstHead(sections?.running[0]?.header ?? null);
      draw({ ...pages, align, ...numbers, ...sections });
    };
    let newFont = false;
    const later = () => {
      if (!disposed && timer === undefined) timer = setTimeout(() => {
        timer = undefined;
        // Only a new width or a font that arrived moves the reader's place; a phone keyboard changes the height alone.
        const port = !editor.isDestroyed && (newFont || sheet.clientWidth !== measuredWidth) ? dom.closest<HTMLElement>("[data-work-scroll]") : null;
        // Nothing is measured while a letter is being composed; the pass after it still holds the place.
        newFont &&= view.composing;
        const stay = port ? widthAnchor(view, port) : undefined;
        measure();
        stay?.();
      }, WAIT_MS);
    };
    const changed = (p: { transaction: Transaction }) => {
      if (p.transaction.docChanged) { edited = true; later(); }
      else if (p.transaction.getMeta(longChapterKey) && drawsReckoned(view)) later();
    };
    measureNow.current = measure;
    const initial = requestAnimationFrame(measure);
    // The stage can adjust its fit after the resize event. Track width only:
    // pagination itself changes the sheet height and must not schedule another pass.
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (sheet.clientWidth !== measuredWidth) later();
    });
    resize?.observe(sheet);
    const stopMedia = watchMedia(dom, later);
    const reading = new MutationObserver(later);
    reading.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reading-font", "data-reading-line-height",
      "data-reading-paragraph-gap", "data-reading-width", "data-reading-letter-spacing"] });
    dom.addEventListener("compositionend", later);
    dom.addEventListener("load", later, true);
    editor.on("transaction", changed);
    window.addEventListener("resize", later);
    void document.fonts?.ready.then(later);
    // `ready` answers at once while no font is asked for yet; one that arrives later (the letters with a caron) breaks the lines elsewhere.
    const fontArrived = () => { newFont = true; later(); };
    document.fonts?.addEventListener?.("loadingdone", fontArrived);
    return () => {
      disposed = true;
      measureNow.current = undefined;
      cancelAnimationFrame(initial);
      resize?.disconnect();
      stopMedia();
      reading.disconnect();
      dom.removeEventListener("compositionend", later);
      dom.removeEventListener("load", later, true);
      clearTimeout(timer);
      editor.off("transaction", changed);
      window.removeEventListener("resize", later);
      document.fonts?.removeEventListener?.("loadingdone", fontArrived);
      plain();
      host.remove();
      setCover(null);
      if (!editor.isDestroyed) {
        draw({ breaks: [], pages: 0, align });
        editor.unregisterPlugin(PAGED_KEY);
      }
    };
  }, [editor, format, mode, toc, drawsTitlePage]);

  useEffect(() => {
    const anchor = restore.current;
    restore.current = undefined;
    if (anchor === undefined) return;
    const frame = requestAnimationFrame(() => {
      measureNow.current?.();
      anchor?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, zoom]);

  if (!cover) return null;
  // The server's values stand first; the session and the notice fill in only what it does not say.
  const page = withCoverFacts(titlePage ? withTitlePageValues(cover.data, titlePage.values, cover.typedDate) : cover.data,
    titlePage ? { ...facts, university: undefined, student: titlePage.values.author ?? facts.student } : facts);
  const faculty = titlePage && facultyCoverOf(page, titlePage, facts.course, {
    typed: cover.typedDate, dueAt: notice?.kind === "available" ? notice.view.dueAt : undefined,
  });
  return createPortal(
    <div className={styles.coverFrame} data-cover-note={titlePage ? coverNoteOf(titlePage, page) : undefined}>
      {faculty ? <FacultyCoverPage lines={faculty} basePt={format.size} /> : <CoverPage cover={page} />}
      <PageBand align={format.numberPosition} label={format.known.numbering && format.numberStart === "all" ? "1" : ""} header={firstHead} />
    </div>,
    cover.host,
  );
}
