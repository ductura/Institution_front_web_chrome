import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { cssZoomOf } from "@ductura/ui";
import { marksKey, writingMarks } from "./marks";
import { noHyphen, noHyphenKey } from "./no-hyphen";
import styles from "./WritingView.module.css";

export function useWritingView(editor: Editor | null, paged: boolean) {
  const [marks, setMarks] = useState(false);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(noHyphen());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(noHyphenKey); };
  }, [editor]);

  useEffect(() => {
    if (!marks || !editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    editor.registerPlugin(writingMarks());
    dom.classList.add(styles.marks!);
    return () => {
      dom.classList.remove(styles.marks!);
      if (!editor.isDestroyed) editor.unregisterPlugin(marksKey);
    };
  }, [editor, marks]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !paged) return;
    const dom = editor.view?.dom;
    const sheet = dom?.closest("article");
    if (!sheet) return;
    const doubleClick = (event: MouseEvent) => {
      const gap = event.target instanceof Element && event.target.closest<HTMLElement>(".ductura-page-gap:not([data-end])");
      if (!gap || !sheet.contains(gap)) return;
      event.preventDefault();
      event.stopPropagation();
      // Keep the clicked seam in place even far down a long manuscript.
      const band = gap.querySelector(".ductura-page-gap__g");
      const scroll = sheet.closest<HTMLElement>("[data-work-scroll]");
      const top = band?.getBoundingClientRect().top;
      setCompact((value) => !value);
      if (scroll && band && top !== undefined) requestAnimationFrame(() => {
        if (band.isConnected) scroll.scrollTop += (band.getBoundingClientRect().top - top) / (cssZoomOf(scroll) || 1);
      });
    };
    sheet.classList.toggle(styles.compact!, compact);
    sheet.addEventListener("dblclick", doubleClick, true);
    return () => {
      sheet.removeEventListener("dblclick", doubleClick, true);
      sheet.classList.remove(styles.compact!);
    };
  }, [editor, compact, paged]);
  return { marks, compact, toggleMarks: () => setMarks(!marks), toggleCompact: () => setCompact(!compact) };
}
