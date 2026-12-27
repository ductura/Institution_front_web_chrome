"use client";

// ED-POB-02: what a citation, a footnote, a link or a cross-reference holds, shown beside it on hover or on keyboard
// focus, without a click. It only reads: a click still opens the small window where the thing is changed, and that
// click, a key or a scroll takes this away. Touch has no hover, so a tap goes straight to that window and a long press
// shows the card instead. An atom picked with the arrow keys is the keyboard's focus too.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { cssZoomOf } from "@ductura/ui";
import { crossReferenceTargets } from "@/editor/cross-references";
import { footnoteWords, type FootnoteLike } from "@/domain/citation/footnote-words";
import { citationLabel } from "@/lib/document/citation-label";
import { crossReferenceMessages } from "@/components/editor/crossref/messages.hr";

import { TIP_DELAY_MS, tipPlace } from "../toolbar/tool-tip";
import tip from "../toolbar/ToolbarBehaviour.module.css";
import { linkedCiteAt } from "./cite-source";

const MARKS = "[data-footnote], [data-cross-reference], .cite, a[href]";
const ATOMS = new Set(["citation", "footnote", "crossReference"]);
export const LONG_PRESS_MS = 500;
/** A finger that moved further than this is scrolling, not pressing. */
const PRESS_SLACK_PX = 10;

export type Preview = { readonly title: string; readonly text: string };

/** What the mark at `pos` holds; null when there is nothing more to say than the page already does. */
export function previewAt(doc: PmNode, pos: number): Preview | null {
  const node = doc.nodeAt(pos);
  if (node?.type.name === "footnote") return { title: "", text: footnoteWords(node.attrs as FootnoteLike, (cited) => citationLabel(cited, (doc.attrs.sources ?? []) as unknown[])) };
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

type Shown = Preview & { readonly box: { left: number; width: number; bottom: number }; readonly place: ReturnType<typeof tipPlace> };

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
        setShown({ ...preview, box, place: tipPlace(box, { width: 0 }, { width: window.innerWidth / z }) });
      }, delay);
    };
    const over = (event: PointerEvent) => {
      const mark = event.pointerType === "mouse" ? markOf(event) : null;
      if (mark) show(mark, TIP_DELAY_MS);
    };
    // The long press: the card while the finger rests on the mark. The click and the menu that follow it are not sent on.
    let press: { id: number; x: number; y: number; timer: number } | null = null;
    let held = false;
    let touched = false;
    const lift = () => { if (press) window.clearTimeout(press.timer); press = null; };
    const down = (event: PointerEvent) => {
      lift();
      held = false;
      typed = false;
      touched = event.pointerType === "touch" || event.pointerType === "pen";
      const mark = touched ? markOf(event) : null;
      if (!mark) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY,
        timer: window.setTimeout(() => { press = null; held = true; show(mark, 0); }, LONG_PRESS_MS) };
    };
    const move = (event: PointerEvent) => {
      if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > PRESS_SLACK_PX) lift();
    };
    const swallow = (event: Event) => {
      // The mouse press and click a lifted finger sends on would move the focus, which takes the card away.
      if (!(event.type === "contextmenu" ? touched && markOf(event) : held)) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.type === "click") held = false;
    };
    let typed = false;
    const keyed = () => { typed = true; hide(); };
    const picked = () => {
      const { selection } = editor.state;
      if (!typed || !(selection instanceof NodeSelection) || !ATOMS.has(selection.node.type.name)) return;
      const mark = editor.view.nodeDOM(selection.from);
      if (mark instanceof Element) show(mark, 0);
    };
    const out = (event: PointerEvent) => {
      // A lifted finger leaves too; its card stays until the next press.
      if (event.pointerType === "touch" || event.pointerType === "pen") return;
      if (current && !(event.relatedTarget instanceof Node && current.contains(event.relatedTarget))) hide();
    };
    const focus = (event: FocusEvent) => {
      const mark = markOf(event);
      if (mark && mark.matches(":focus-visible")) show(mark, 0);
    };
    // A scroll moves a shown card off its mark. A card still waiting is measured when it is drawn, so it stays: the
    // page can settle by a few pixels just as the pointer arrives.
    const scroll = () => setShown(null);
    dom.addEventListener("pointerdown", down);
    dom.addEventListener("pointermove", move);
    dom.addEventListener("pointerup", lift);
    dom.addEventListener("pointercancel", lift);
    dom.addEventListener("mousedown", swallow, true);
    dom.addEventListener("click", swallow, true);
    dom.addEventListener("contextmenu", swallow, true);
    editor.on("selectionUpdate", picked);
    dom.addEventListener("pointerover", over);
    dom.addEventListener("pointerout", out);
    dom.addEventListener("focusin", focus);
    dom.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("keydown", keyed, true);
    window.addEventListener("scroll", scroll, true);
    return () => {
      hide();
      lift();
      dom.removeEventListener("pointerdown", down);
      dom.removeEventListener("pointermove", move);
      dom.removeEventListener("pointerup", lift);
      dom.removeEventListener("pointercancel", lift);
      dom.removeEventListener("mousedown", swallow, true);
      dom.removeEventListener("click", swallow, true);
      dom.removeEventListener("contextmenu", swallow, true);
      editor.off("selectionUpdate", picked);
      dom.removeEventListener("pointerover", over);
      dom.removeEventListener("pointerout", out);
      dom.removeEventListener("focusin", focus);
      dom.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("keydown", keyed, true);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [editor]);

  // Placed once drawn, so its own width is known.
  useLayoutEffect(() => {
    const el = card.current;
    if (!shown || !el) return;
    const place = tipPlace(shown.box, { width: el.offsetWidth }, { width: window.innerWidth / cssZoomOf(el) });
    if (place.left !== shown.place.left) setShown({ ...shown, place });
  }, [shown]);

  return shown === null ? null : (
    <div ref={card} role="tooltip" className={tip.tip} style={shown.place}>
      {shown.title ? <span className={tip.tipName}>{shown.title}</span> : null}
      <p className={tip.tipText}>{shown.text}</p>
    </div>
  );
}
