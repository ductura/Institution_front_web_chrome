"use client";

// ED-POB-02: what a citation, a footnote, a link or a cross-reference holds, shown beside it on hover or on keyboard
// focus, without a click. It only reads: a click still opens the small window where the thing is changed, and that
// click, a key or a scroll takes this away. Touch has no hover, so a tap goes straight to that window.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cssZoomOf } from "@ductura/ui";
import { crossReferenceTargets } from "@/editor/cross-references";
import { crossReferenceMessages } from "@/components/editor/crossref/messages.hr";

import { TIP_DELAY_MS, tipPlace } from "../toolbar/tool-tip";
import tip from "../toolbar/ToolbarBehaviour.module.css";
import { linkedCiteAt } from "./cite-source";

const MARKS = "[data-footnote], [data-cross-reference], .cite, a[href]";

export type Preview = { readonly title: string; readonly text: string };

/** What the mark at `pos` holds; null when there is nothing more to say than the page already does. */
export function previewAt(doc: PmNode, pos: number): Preview | null {
  const node = doc.nodeAt(pos);
  if (node?.type.name === "footnote") return { title: "", text: String(node.attrs.text) };
  if (node?.type.name === "crossReference") {
    const target = crossReferenceTargets(doc).find(({ id }) => id === node.attrs.targetId);
    return { title: crossReferenceMessages.title, text: target ? target.label : crossReferenceMessages.missing };
  }
  if (node?.type.name === "citation") {
    const cite = linkedCiteAt(doc, { pos, inside: pos });
    return cite ? { title: cite.label, text: [cite.title, cite.locator].filter(Boolean).join(", ") || cite.entry } : null;
  }
  const link = node?.marks.find((mark) => mark.type.name === "link");
  return link ? { title: "", text: String(link.attrs.href) } : null;
}

/** The place in the work of a drawn mark: a link is text, the others are one node each. */
function posOf(editor: Editor, mark: Element): number | null {
  const holder = mark.parentNode;
  if (!holder) return null;
  try {
    if (mark.matches("a")) return editor.view.posAtDOM(mark, 0);
    return editor.view.posAtDOM(holder, Array.prototype.indexOf.call(holder.childNodes, mark));
  } catch {
    return null;
  }
}

type Shown = Preview & { readonly box: { left: number; width: number; bottom: number }; readonly top: number; readonly left: number };

export function MarkPreview({ editor }: { editor: Editor | null }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    let timer = 0;
    let current: Element | null = null;
    const hide = () => { window.clearTimeout(timer); current = null; setShown(null); };
    const markOf = (event: Event) => {
      const mark = event.target instanceof Element ? event.target.closest(MARKS) : null;
      return mark && dom.contains(mark) ? mark : null;
    };
    const show = (mark: Element, delay: number) => {
      if (mark === current) return;
      hide();
      current = mark;
      timer = window.setTimeout(() => {
        const pos = editor.isDestroyed || !mark.isConnected ? null : posOf(editor, mark);
        const preview = pos === null ? null : previewAt(editor.state.doc, pos);
        if (!preview) return;
        // Screen px to the card's own CSS px (the editor is zoomed on wide screens).
        const z = cssZoomOf(dom);
        const r = mark.getBoundingClientRect();
        const box = { left: r.left / z, width: r.width / z, bottom: r.bottom / z };
        setShown({ ...preview, box, top: box.bottom + 8, left: box.left });
      }, delay);
    };
    const over = (event: PointerEvent) => {
      const mark = event.pointerType === "mouse" ? markOf(event) : null;
      if (mark) show(mark, TIP_DELAY_MS);
    };
    const out = (event: PointerEvent) => {
      if (current && !(event.relatedTarget instanceof Node && current.contains(event.relatedTarget))) hide();
    };
    const focus = (event: FocusEvent) => {
      const mark = markOf(event);
      if (mark && mark.matches(":focus-visible")) show(mark, 0);
    };
    // A scroll moves a shown card off its mark. A card still waiting is measured when it is drawn, so it stays: the
    // page can settle by a few pixels just as the pointer arrives.
    const scroll = () => setShown(null);
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerout", out);
    dom.addEventListener("focusin", focus);
    dom.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", hide, true);
    window.addEventListener("scroll", scroll, true);
    return () => {
      hide();
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerout", out);
      dom.removeEventListener("focusin", focus);
      dom.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", hide, true);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [editor]);

  // Placed once drawn, so its own width is known.
  useLayoutEffect(() => {
    const el = card.current;
    if (!shown || !el) return;
    const place = tipPlace(shown.box, { width: el.offsetWidth }, { width: window.innerWidth / cssZoomOf(el) });
    if (place.left !== shown.left || place.top !== shown.top) setShown({ ...shown, ...place });
  }, [shown]);

  return shown === null ? null : (
    <div ref={card} role="tooltip" className={tip.tip} style={{ top: shown.top, left: shown.left }}>
      {shown.title ? <span className={tip.tipName}>{shown.title}</span> : null}
      <p className={tip.tipText}>{shown.text}</p>
    </div>
  );
}
