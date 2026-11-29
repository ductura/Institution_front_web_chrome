// ED-133 (prototype pages.js): while "List podijeljen na stranice" is on, the sheet takes the faculty's
// font, size and spacing and is cut into pages measured in the browser. Re-measured after every change of
// the text and of the window. Nothing is saved but the choice; the document never changes.
import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";

import type { PageFormat } from "@/components/editor/pages/page-format";

import { geometryOf, MIN_WIDTH_PX, pageBreaks, readPaged, watchPaged } from "./paged";
import { measureBlocks, PAGED_KEY, pagedPlugin, type Drawn } from "./paged-plugin";
import styles from "./Paged.module.css";

const VARS = ["--paged-font", "--paged-size", "--paged-line", "--paged-top", "--paged-bottom", "--paged-side"] as const;
const WAIT_MS = 250;

/** Lays the pages over the sheet of the given editor; draws nothing itself. */
export function PagedSheet({ editor, format }: { editor: Editor | null; format: PageFormat }) {
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(readPaged()); return watchPaged(setOn); }, []);

  useEffect(() => {
    if (!on || !editor || editor.isDestroyed) return;
    const view = editor.view;
    const dom = view.dom as HTMLElement;
    const align: Drawn["align"] = format.numberPosition;
    editor.registerPlugin(pagedPlugin());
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
      if (window.innerWidth < MIN_WIDTH_PX) { plain(); draw({ breaks: [], pages: 0, align }); return; }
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
      if (!editor.isDestroyed) editor.unregisterPlugin(PAGED_KEY);
    };
  }, [editor, format, on]);

  return null;
}
