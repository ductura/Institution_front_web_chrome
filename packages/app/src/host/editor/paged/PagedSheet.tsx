// ED-133 (prototype pages.js): while "List podijeljen na stranice" is on, the sheet takes the faculty's
// font, size and spacing and is cut into pages measured in the browser. Re-measured after every change of
// the text and of the window. Nothing is saved but the choice; the document never changes.
// ED-PIKSEL: as the prototype's `#sheet.pg`, the sheet's padding IS the page's margins, so one centimetre is the sheet's width
// over the 21 cm of an A4 page; the geometry is set as `--pg-*` on the sheet (`article[data-paged]`) and the look follows from
// those (Paged.module.css, shell/prototype-look.css).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";

import { CoverPage } from "@/components/editor/pages/CoverPage";
import { buildCover, type Cover, type CoverWork } from "@/components/editor/pages/cover";
import { readCover } from "@/components/editor/pages/cover-v4";
import { pagesMessages } from "@/components/editor/pages/messages.hr";
import { PAGE_WIDTH_CM, type PageFormat } from "@/components/editor/pages/page-format";
import { BREAKPOINTS } from "@/components/editor/layout/layout-settings";

import { geometryOf, pageBreaks, readPaged, watchPaged } from "./paged";
import { measureBlocks, PAGED_KEY, pagedPlugin, type Drawn } from "./paged-plugin";
import { PageBand } from "./PageBand";
import styles from "./Paged.module.css";

const VARS = ["--pg-w", "--pg-mt", "--pg-mb", "--pg-ml", "--pg-mr", "--pg-fs", "--pg-lh", "--pg-font", "--pg-h", "--pg-gap", "--pg-after"] as const;
/** The prototype's 26 px band between two sheets and the 6 pt after a paragraph (pages.js `applyCss`). */
const GAP_PX = 26;
/** Below this sheet width the band narrows with the page, down to a thin line of the canvas. */
const FULL_WIDTH_PX = 640;
const MIN_GAP_PX = 10;
const PT_CM = 0.03528;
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

/** "Podaci za naslovnicu": the work panel owns the dialog, so the note presses that card's own button. */
function openCoverData() {
  const label = pagesMessages.coverEdit;
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim() === label && !b.closest("[data-paged-cover]"));
  button?.click();
}

/**
 * ED-STUD-MOBITEL-PRIJELOM (Daniel 11. 12., replaces "a narrow window keeps the pages" of 7. 12. for phones):
 * on a phone the text reflows at its reading size, with no drawn pages and no title page.
 */
export const reflowsOnPhone = (viewportWidth: number) => viewportWidth > 0 && viewportWidth <= BREAKPOINTS.phone;

/** Lays the pages over the sheet of the given editor; draws nothing itself. */
export function PagedSheet({ editor, format }: { editor: Editor | null; format: PageFormat }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(readPaged()); return watchPaged(setOn); }, []);
  // The title page above the first page; null while the pages are not drawn.
  const [cover, setCover] = useState<{ host: HTMLElement; data: Cover; editable: boolean } | null>(null);

  useEffect(() => {
    if (!on || !editor || editor.isDestroyed) return;
    const view = editor.view;
    const dom = view.dom as HTMLElement;
    const sheet = sheetOf(dom);
    if (!sheet) return;
    const align: Drawn["align"] = format.numberPosition;
    editor.registerPlugin(pagedPlugin());
    const host = coverHostOf(sheet);
    let last = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const draw = (drawn: Drawn) => {
      const sig = JSON.stringify(drawn);
      if (sig === last || editor.isDestroyed) return;
      last = sig;
      view.dispatch(view.state.tr.setMeta(PAGED_KEY, drawn).setMeta("addToHistory", false));
    };
    const plain = () => { delete sheet.dataset.paged; VARS.forEach((k) => sheet.style.removeProperty(k)); };
    let measuredWidth = 0;
    const measure = () => {
      if (editor.isDestroyed) return;
      if (reflowsOnPhone(window.innerWidth)) {
        plain();
        setCover(null);
        draw({ breaks: [], pages: 0, align });
        return;
      }
      // A narrow window above a phone keeps the pages, drawn smaller as Word's "page width" (Daniel 7. 12.): the type and
      // the margins follow the width, so a line breaks where it breaks on a wide window; the band shrinks with them.
      // Switching out of continuous view changes both the stage padding and
      // the sheet zoom. Read the resulting A4 width, including after a resize.
      sheet.dataset.paged = "";
      const width = sheet.clientWidth;
      if (!(width > 0)) { plain(); return; }
      measuredWidth = width;
      const { top, bottom, left, right } = format.margins;
      const px = width / PAGE_WIDTH_CM;
      const g = geometryOf(format, (width * (PAGE_WIDTH_CM - left - right)) / PAGE_WIDTH_CM);
      const set = (name: (typeof VARS)[number], value: string) => sheet.style.setProperty(name, value);
      set("--pg-w", `${width}px`);
      set("--pg-mt", `${top * px}px`);
      set("--pg-mb", `${bottom * px}px`);
      set("--pg-ml", `${left * px}px`);
      set("--pg-mr", `${right * px}px`);
      set("--pg-fs", `${g.fontSize}px`);
      set("--pg-lh", String(g.lineHeight));
      set("--pg-font", g.font);
      set("--pg-h", `${g.textHeight}px`);
      set("--pg-gap", `${Math.max(MIN_GAP_PX, Math.round(GAP_PX * Math.min(1, width / FULL_WIDTH_PX)))}px`);
      set("--pg-after", `${6 * PT_CM * px}px`);
      setCover({
        host, editable: editor.isEditable,
        data: pagedCover(editor, { title: sheetTitleOf(sheet), unit: format.unit }, new Date()),
      });
      draw({ ...pageBreaks(measureBlocks(view), g.textHeight), align });
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(measure, WAIT_MS); };
    const changed = (p: { transaction: { docChanged: boolean } }) => { if (p.transaction.docChanged) later(); };
    measure();
    // The stage can adjust its fit after the resize event. Track width only:
    // pagination itself changes the sheet height and must not schedule another pass.
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (sheet.hasAttribute("data-paged") && sheet.clientWidth !== measuredWidth) later();
    });
    resize?.observe(sheet);
    editor.on("transaction", changed);
    window.addEventListener("resize", later);
    void document.fonts?.ready.then(later);
    return () => {
      resize?.disconnect();
      clearTimeout(timer);
      editor.off("transaction", changed);
      window.removeEventListener("resize", later);
      plain();
      host.remove();
      setCover(null);
      if (!editor.isDestroyed) editor.unregisterPlugin(PAGED_KEY);
    };
  }, [editor, format, on]);

  if (!cover) return null;
  const rule = format.coverRules[0];
  return createPortal(
    <div className={styles.coverFrame}>
      <CoverPage cover={cover.data} note={cover.editable ? { rule: rule ?? null, onEdit: openCoverData } : undefined} />
      <PageBand />
    </div>,
    cover.host,
  );
}
