// ED-133 (prototype pages.js): while "List podijeljen na stranice" is on, the sheet takes the faculty's
// font, size and spacing and is cut into pages measured in the browser. Re-measured after every change of
// the text and of the window. Nothing is saved but the choice; the document never changes.
import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";

import { CoverPage } from "@/components/editor/pages/CoverPage";
import { buildCover, type Cover, type CoverWork } from "@/components/editor/pages/cover";
import { readCover } from "@/components/editor/pages/cover-v4";
import type { PageFormat } from "@/components/editor/pages/page-format";

import { geometryOf, MIN_WIDTH_PX, pageBreaks, readPaged, watchPaged } from "./paged";
import { measureBlocks, PAGED_KEY, pagedPlugin, type Drawn } from "./paged-plugin";
import styles from "./Paged.module.css";

const VARS = ["--paged-font", "--paged-size", "--paged-line", "--paged-top", "--paged-bottom", "--paged-side"] as const;
const WAIT_MS = 250;

/** Where the title page goes: a host just before the text, inside the sheet (prototype pages.js `coverBox`). */
function coverHostOf(dom: HTMLElement): HTMLElement | null {
  const parent = dom.parentElement;
  if (!parent) return null;
  const host = document.createElement("div");
  host.dataset.paged = "cover";
  parent.insertBefore(host, dom);
  return host;
}

/** The work's title as the sheet shows it; the document's own headings are sections, not the work's name. */
const sheetTitleOf = (dom: HTMLElement) => dom.closest("article")?.querySelector("h1")?.textContent ?? "";

/** The title page from what the work keeps (a v4 sheet's study, place and date); none kept, the general values. */
export function pagedCover(editor: Pick<Editor, "schema" | "state">, work: CoverWork, now: Date): Cover {
  return buildCover(readCover(editor) ?? {}, work, now);
}

/** Lays the pages over the sheet of the given editor; draws nothing itself. */
export function PagedSheet({ editor, format }: { editor: Editor | null; format: PageFormat }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(readPaged()); return watchPaged(setOn); }, []);
  // The title page above the first page; null while the pages are not drawn (off, or the window too narrow).
  const [cover, setCover] = useState<{ host: HTMLElement; style: CSSProperties; title: string; data: Cover } | null>(null);

  useEffect(() => {
    if (!on || !editor || editor.isDestroyed) return;
    const view = editor.view;
    const dom = view.dom as HTMLElement;
    const align: Drawn["align"] = format.numberPosition;
    editor.registerPlugin(pagedPlugin());
    const host = coverHostOf(dom);
    let last = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const draw = (drawn: Drawn) => {
      const sig = JSON.stringify(drawn);
      if (sig === last || editor.isDestroyed) return;
      last = sig;
      view.dispatch(view.state.tr.setMeta(PAGED_KEY, drawn).setMeta("addToHistory", false));
    };
    const plain = () => { dom.classList.remove(styles.paged ?? ""); VARS.forEach((k) => dom.style.removeProperty(k)); };
    const measure = () => {
      if (editor.isDestroyed) return;
      if (window.innerWidth < MIN_WIDTH_PX) { plain(); setCover(null); draw({ breaks: [], pages: 0, align }); return; }
      const css = window.getComputedStyle(dom);
      const side = parseFloat(css.paddingLeft) || 0;
      const width = dom.clientWidth - side - (parseFloat(css.paddingRight) || 0);
      if (!(width > 0)) return;
      const g = geometryOf(format, width);
      dom.classList.add(styles.paged ?? "");
      dom.style.setProperty("--paged-font", g.font);
      dom.style.setProperty("--paged-size", `${g.fontSize}px`);
      dom.style.setProperty("--paged-line", String(g.lineHeight));
      dom.style.setProperty("--paged-top", `${format.margins.top * g.px}px`);
      dom.style.setProperty("--paged-bottom", `${format.margins.bottom * g.px}px`);
      dom.style.setProperty("--paged-side", `${side}px`);
      if (host) {
        setCover({
          host, title: sheetTitleOf(dom),
          data: pagedCover(editor, { title: sheetTitleOf(dom), unit: format.unit }, new Date()),
          style: {
            "--paged-font": g.font, "--paged-size": `${g.fontSize}px`, "--paged-line": String(g.lineHeight),
            "--paged-top": `${format.margins.top * g.px}px`, "--paged-bottom": `${format.margins.bottom * g.px}px`,
            "--paged-side": `${side}px`, "--cover-h": `${g.textHeight}px`,
          } as CSSProperties,
        });
      }
      draw({ ...pageBreaks(measureBlocks(view), g.textHeight), align });
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(measure, WAIT_MS); };
    const changed = (p: { transaction: { docChanged: boolean } }) => { if (p.transaction.docChanged) later(); };
    measure();
    editor.on("transaction", changed);
    window.addEventListener("resize", later);
    void document.fonts?.ready.then(later);
    return () => {
      clearTimeout(timer);
      editor.off("transaction", changed);
      window.removeEventListener("resize", later);
      plain();
      host?.remove();
      setCover(null);
      if (!editor.isDestroyed) editor.unregisterPlugin(PAGED_KEY);
    };
  }, [editor, format, on]);

  if (!cover) return null;
  return createPortal(
    <div className={styles.coverFrame} style={cover.style}>
      <CoverPage cover={cover.data} />
      <div className={styles.coverGap} aria-hidden="true" />
    </div>,
    cover.host,
  );
}
