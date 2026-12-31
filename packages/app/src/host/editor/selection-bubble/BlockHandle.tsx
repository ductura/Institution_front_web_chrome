"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { cssZoomOf } from "@ductura/ui";
import { beginListDrag, dropListInEditor } from "../../../../../editor-core/src/lists";
import { beginBlockDrag, dropBlocksInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { onlyChapterKey } from "../left/only-chapter";
import { scrollBoxOf } from "../ogl-alati/TypewriterHost";
import { BLOCK_RING_EVENT, type BlockRingRequest } from "../ring/block-tools";
import { plateColumn } from "../plate/plate-place";
import { selectionBubbleHr as t } from "./messages.hr";
import styles from "./SelectionBubble.module.css";

type Drag = NonNullable<ReturnType<typeof beginBlockDrag | typeof beginListDrag>>;
type Drop = { target: number; by: -1 | 0 | 1 };

// The row "+" reaches 11 + 9 + 3 px into the margin. Its toolbar appears after a short hover,
// so reserve the column even before it mounts (34 px tool plus padding and borders).
const TABLE_EDGE = 24, PLATE_WIDTH = 42;

const item = (name?: string) => name === "orderedItem" || name === "bulletItem";

// ED-POB-83 owns moves within a list. A selection starting in ordinary text can
// still end between a parent and its descendants. Check both ends, in either direction.
function cutsList(editor: Editor, at: number) {
  const edge = editor.state.doc.resolve(at);
  return item(edge.nodeBefore?.type.name) && item(edge.nodeAfter?.type.name);
}

function blockDrag(editor: Editor, at: number) {
  const drag = beginBlockDrag(editor.state, at);
  return drag && !cutsList(editor, drag.from) && !cutsList(editor, drag.to) ? drag : null;
}

/** Pointer alternative to the existing move up/down commands. The tool dot owns its own drag gesture. */
export function BlockHandle({ editor }: { editor: Editor }) {
  const grip = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handle = grip.current!;
    const line = marker.current!;
    const dom = editor.view.dom;
    const boxElement = scrollBoxOf(dom);
    if (!boxElement) return;
    const sheet = boxElement;
    const controller = new AbortController();
    const { signal } = controller;
    let source: { pos: number; node: HTMLElement } | null = null;
    let active: { drag: Drag; press: PointerEvent } | null = null;
    let frame = 0;
    const ready = () => !editor.isDestroyed && editor.isEditable && !editor.view.composing && !onlyChapterKey(editor.state);

    function clear() {
      cancelAnimationFrame(frame);
      const pointer = active?.press.pointerId;
      active = source = null;
      handle.hidden = line.hidden = true;
      if (pointer !== undefined && handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer);
    }

    // Resolve through ProseMirror rather than counting DOM children (page spacers and decorations).
    function block(el: Element | null) {
      if (!el || el === dom || !dom.contains(el)) return null;
      while (el.parentElement && el.parentElement !== dom) el = el.parentElement;
      if (!(el instanceof HTMLElement)) return null;
      const pos = editor.view.posAtDOM(dom, Array.prototype.indexOf.call(dom.childNodes, el), 1);
      return pos >= 0 && pos < editor.state.doc.content.size && editor.view.nodeDOM(pos) === el ? { pos, node: el } : null;
    }

    function show(e: PointerEvent) {
      if (active || e.buttons || !e.isPrimary || e.target === handle) return;
      // Resolve only when entering another block. Repeated movements over the same text
      // need no document walk, even in a work with thousands of paragraphs.
      if (e.type === "pointermove" && source && e.target instanceof Element && source.node.contains(e.target)
        && Math.abs(e.clientY - handle.getBoundingClientRect().y - handle.offsetHeight / 2) < 16) return;
      const hit = block(e.target instanceof Element ? e.target : null);
      if (!hit || !ready()) return clear();
      const list = item(editor.state.doc.nodeAt(hit.pos)?.type.name);
      // Scanning a whole list for descendants is only needed on pointer down.
      if (!list && !blockDrag(editor, hit.pos)) return clear();
      handle.title = list ? t.dragItem : t.dragBlock;
      const rect = hit.node.getBoundingClientRect();
      handle.hidden = false;
      const z = cssZoomOf(handle);
      const room = sheet.getBoundingClientRect();
      const left = Math.min(dom.getBoundingClientRect().left, rect.left);
      const table = hit.node.matches('[data-atom="table"]');
      let right = left - (table ? TABLE_EDGE * cssZoomOf(hit.node) : 4 * z);
      if (table) {
        const width = window.matchMedia?.("(any-pointer: coarse) and (max-width: 920px)").matches ? 52 : PLATE_WIDTH;
        const column = plateColumn(left, (dom.closest("article") ?? dom).getBoundingClientRect().left, room, width * z);
        if (column !== null) right = Math.min(right, column - 4 * z);
      }
      const x = right / z - handle.offsetWidth;
      if (x * z < room.left) return clear();
      handle.style.left = `${x}px`;
      const middle = (rect.top + rect.bottom) / 2;
      const center = rect.height < 30 ? middle : Math.max(rect.top + 14, Math.min(rect.bottom - 14, e.clientY));
      handle.style.top = `${center / z - handle.offsetHeight / 2}px`;
      source = hit;
    }

    function mark(left: number, right: number, y: number) {
      delete line.dataset.shift;
      const z = cssZoomOf(line);
      line.style.left = `${left / z}px`;
      line.style.width = `${(right - left) / z}px`;
      line.style.top = `${y / z - 1}px`;
      line.hidden = false;
    }

    function preview(e: PointerEvent, scroll: boolean): Drop | null {
      cancelAnimationFrame(frame);
      line.hidden = true;
      if (!active || !ready()) return null;
      const { press, drag } = active;
      const { clientX: x, clientY: y } = e;
      if (Math.hypot(x - press.clientX, y - press.clientY) < 5) return null;
      const box = sheet.getBoundingClientRect();
      if (x < box.left || x >= box.right || y < box.top || y >= box.bottom) return null;
      const area = dom.getBoundingClientRect();
      // ED-POB-83: shift one level in place only while still beside the original row.
      // Moving past it instead chooses a vertical destination, never both operations.
      if ("level" in drag && source && Math.abs(y - press.clientY) < 14) {
        const rect = source.node.getBoundingClientRect();
        if (y >= rect.top && y <= rect.bottom) {
          const dx = x - press.clientX;
          const by = dx > 0 ? 1 : -1;
          if (Math.abs(dx) < 24 || !drag.plan(editor.state, drag.from, by)) return null;
          const width = 32 * cssZoomOf(line);
          const left = Math.max(area.left, rect.left - (by < 0 ? width : 0));
          mark(left, left + width, rect.bottom);
          line.dataset.shift = by > 0 ? "right" : "left";
          return { target: drag.from, by };
        }
      }
      const reach = 54;
      const speed = Math.min(0, y - box.top - reach) + Math.max(0, y - box.bottom + reach);
      if (scroll && speed) {
        frame = requestAnimationFrame(() => {
          const before = sheet.scrollTop;
          // The stage normally scrolls smoothly. Each frame must see its own displacement
          // before deciding whether the edge was reached and locating the next drop line.
          sheet.scrollBy({ ["top"]: Math.sign(speed) * Math.ceil(Math.abs(speed) / 4), behavior: "instant" });
          if (before !== sheet.scrollTop) preview(e, true);
        });
      }
      const el = document.elementFromPoint(Math.max(area.left + 1, Math.min(x, area.right - 1)), y);
      if (!el || !dom.contains(el)) return null;
      let hit = block(el);
      if (!hit) {
        const near = editor.view.posAtCoords({ left: area.left + area.width / 2, ["top"]: y });
        if (!near) return null;
        const pos = editor.state.doc.resolve(near.pos);
        const node = editor.view.nodeDOM(pos.depth ? pos.before(1) : pos.pos);
        hit = block(node instanceof Element ? node : null);
      }
      if (!hit) return null;
      const rect = hit.node.getBoundingClientRect();
      const after = y > rect.top + rect.height / 2;
      const target = hit.pos + (after ? editor.state.doc.nodeAt(hit.pos)!.nodeSize : 0);
      if (!drag.plan(editor.state, target) || (!("level" in drag) && cutsList(editor, target))) return null;
      mark(area.left, area.right, after ? rect.bottom : rect.top);
      return { target, by: 0 };
    }

    sheet.addEventListener("pointerleave", (e) => {
      if (!active && e.pointerType !== "touch" && e.relatedTarget !== handle) clear();
    }, { signal });
    dom.addEventListener("pointermove", show, { signal });
    dom.addEventListener("pointerup", show, { signal });
    handle.addEventListener("pointerdown", (e) => {
      if (!source || !e.isPrimary || e.button !== 0 || !ready() || editor.view.nodeDOM(source.pos) !== source.node) return;
      const drag = item(editor.state.doc.nodeAt(source.pos)?.type.name)
        ? beginListDrag(editor.state, source.pos) : blockDrag(editor, source.pos);
      if (!drag) return;
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      active = { drag, press: e };
    }, { signal });
    handle.addEventListener("pointermove", (e) => {
      if (active?.press.pointerId === e.pointerId) preview(e, true);
    }, { signal });
    handle.addEventListener("pointerup", (e) => {
      if (active?.press.pointerId !== e.pointerId) return;
      const { drag, press } = active;
      // ED-POB-77.a: a press that did not move is a click: it opens the ring of the block.
      if (Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) < 5 && source) {
        const detail: BlockRingRequest = { pos: source.pos, x: e.clientX, y: e.clientY, keyboard: false };
        clear();
        // After the pointer events of this release: the ring would otherwise take them for a press outside of it.
        setTimeout(() => { if (!editor.isDestroyed) dom.dispatchEvent(new CustomEvent(BLOCK_RING_EVENT, { detail })); }, 0);
        return;
      }
      const drop = preview(e, false);
      clear();
      if (!drop) return;
      const moved = "level" in drag ? dropListInEditor(editor, drag, drop.target, drop.by)
        : dropBlocksInEditor(editor, drag, drop.target);
      if (moved) dom.focus({ preventScroll: true });
    }, { signal });
    handle.addEventListener("lostpointercapture", clear, { signal });
    handle.addEventListener("pointercancel", clear, { signal });
    window.addEventListener("keydown", (e) => {
      if (active && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); clear(); }
      else if (!active) clear();
    }, { signal, capture: true });
    window.addEventListener("scroll", () => { if (!active) clear(); }, { signal, capture: true });
    window.addEventListener("resize", clear, { signal });
    window.addEventListener("blur", clear, { signal });
    editor.on("update", clear);
    return () => { controller.abort(); editor.off("update", clear); clear(); };
  }, [editor]);

  return createPortal(<>
    <div ref={grip} hidden aria-hidden="true" data-block-handle="" className={styles.grip} title={t.dragBlock} />
    <div ref={marker} hidden aria-hidden="true" data-block-drop="" className={styles.dropLine} />
  </>, document.body);
}
