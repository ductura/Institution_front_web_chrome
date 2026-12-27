"use client";

// ED-KRUG-01: the dot beside the pointer and the ring of tools it opens, on the student's sheet (ductura/.github,
// prototipovi/editor-krug). A click only puts the caret: the sentence round it is shaded, never selected. The dot
// stands where the mouse was let go and stays by that place of the sheet; for a selection made with the keys it
// stands at its end, and Tab goes to it. The first change of the text takes it away.
import "./ring.css";

import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { besidePointer, cssZoomOf, ToolRing, type RingItem, type RingOpen, type RingPlace } from "@ductura/ui";

import { useStudentToast } from "../../student/toast/StudentToasts";
import { scrollBoxOf } from "../ogl-alati/TypewriterHost";
import { DELAY_MS, QUIET_SELECTION } from "../selection-bubble/bubble-model";
import type { Span } from "../selection-bubble/selection-unit";
import { ringHr as t } from "./messages.hr";
import { ringPreview, shade, type RingPreview } from "./ring-preview";
import { applyTool, ringRange, ringTools, type RingWork } from "./ring-tools";

type Point = { readonly x: number; readonly y: number };
/** `x` and `y` are from the sheet's corner in its own px, so the place holds when the sheet scrolls or is zoomed. */
type Spot = Point & { readonly id: number; readonly range: Span; readonly items: readonly RingItem[] };
/** Opens the ring for a right click of the mouse in the text; false for any other way to the menu, or when no ring stands there. */
export type OpenRingAt = (event: MouseEvent) => boolean;
type Props = { editor: Editor; work: RingWork; open: RingOpen; onOpenChange: (open: RingOpen) => void; openAt: RefObject<OpenRingAt | null> };

export function EditorRing({ editor, work, open, onOpenChange, openAt }: Props) {
  const toast = useStudentToast();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [looked, setLooked] = useState<RingItem | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<RingPreview | null>(null);

  const clear = () => {
    setSpot(null);
    setLooked(null);
    onOpenChange(false);
  };
  /** The dot at a place of the window; `same` keeps it where it is and only reads the text again. */
  const put = (at: Point, same = false): boolean => {
    const tools = ringTools(editor, work);
    if (!tools) { clear(); return false; }
    const { dom } = editor.view;
    const sheet = dom.getBoundingClientRect();
    const zoom = cssZoomOf(dom);
    setSpot((old) => ({ ...tools, x: (at.x - sheet.x) / zoom, y: (at.y - sheet.y) / zoom, id: (old?.id ?? 0) + (same && old ? 0 : 1) }));
    return true;
  };
  const change = (next: RingOpen) => {
    if (!next) { onOpenChange(false); return; }
    // What the work can take is read when the ring opens, not when the dot came.
    const tools = ringTools(editor, work);
    if (!tools || !spot) { clear(); return; }
    setSpot({ ...spot, ...tools });
    onOpenChange(next);
  };
  const pick = (item: RingItem) => {
    if (!spot) return;
    preview.current?.show(spot.range, null);
    setLooked(null);
    if (!applyTool(editor, work, spot.range, item)) toast(t.gone, "error");
  };
  const place = (): RingPlace | null => {
    if (!spot || editor.isDestroyed) return null;
    const { dom } = editor.view;
    const sheet = dom.getBoundingClientRect();
    const paper = (dom.closest(".sheet") ?? dom).getBoundingClientRect();
    const seen = scrollBoxOf(dom)?.getBoundingClientRect();
    const zoom = cssZoomOf(dom);
    const [x, y] = [sheet.x + spot.x * zoom, sheet.y + spot.y * zoom];
    if (!open && seen && y > seen.bottom - 10) return null;
    const range = ringRange(editor.state);
    if (!range) return null;
    try {
      const [from, to] = [editor.view.coordsAtPos(range.from), editor.view.coordsAtPos(range.to, -1)];
      return { x, y, textStart: from.top, textEnd: to.bottom, left: paper.left, right: paper.right, ceiling: seen?.y ?? 0 };
    } catch {
      return null;
    }
  };

  const putNow = useEffectEvent(put);
  const clearNow = useEffectEvent(clear);
  const hasSpot = useEffectEvent(() => spot !== null);
  const byRightClick = useEffectEvent((at: Point) => {
    if (!put(at)) return false;
    onOpenChange("pointer");
    return true;
  });
  useEffect(() => {
    if (editor.isDestroyed) return;
    const { dom } = editor.view;
    const drawn = ringPreview(editor);
    preview.current = drawn;
    const on = new AbortController();
    const { signal } = on;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let down = false;
    /** Where the mouse was let go; null once the keys move the selection. */
    let pointer: Point | null = null;
    /** The last thing pressed was the mouse: Shift+F10 in the text gives a menu event with a place too. */
    let mouse = false;
    openAt.current = (event) => {
      if (!mouse) return false;
      clearTimeout(timer);
      pointer = besidePointer(event);
      return byRightClick(pointer);
    };

    dom.addEventListener("pointerdown", (event) => { clearTimeout(timer); pointer = null; down = event.button === 0; mouse = event.pointerType !== "touch"; clearNow(); }, { signal, capture: true });
    window.addEventListener("pointerup", (event) => {
      if (!down) return;
      down = false;
      const at = besidePointer(event);
      pointer = at;
      // The editor reads the click's selection after the release.
      timer = setTimeout(() => putNow(at), 0);
    }, { signal, capture: true });
    window.addEventListener("pointercancel", () => { down = false; }, { signal, capture: true });
    dom.addEventListener("keydown", () => { pointer = null; mouse = false; }, { signal, capture: true });
    // After the sheet's own keys: Tab goes to the dot only where the text has no use for it.
    window.addEventListener("keydown", (event) => {
      const dot = host.current?.querySelector("button");
      if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey || !dot) return;
      if (document.activeElement === dot) {
        // The dot stands at the end of the page, but in the order of keys it follows the text.
        dom.focus({ preventScroll: true });
        if (event.shiftKey) event.preventDefault();
      } else if (!event.shiftKey && !event.defaultPrevented && event.target === dom) {
        dot.focus({ preventScroll: true });
        if (document.activeElement === dot) event.preventDefault();
      }
    }, { signal });

    const moved = () => {
      if (down) return;
      clearTimeout(timer);
      if (pointer) { putNow(pointer, hasSpot()); return; }
      clearNow();
      if (editor.state.selection.empty) return;
      timer = setTimeout(() => {
        if (editor.isDestroyed || !editor.view.hasFocus()) return;
        try {
          const end = editor.view.coordsAtPos(editor.state.selection.to, -1);
          putNow({ x: end.right + 16, y: end.bottom + 16 });
        } catch { /* not drawn yet: no dot */ }
      }, DELAY_MS);
    };
    const changed = ({ transaction }: { transaction: Transaction }) => {
      const jump = transaction.getMeta(QUIET_SELECTION);
      // Marks and kinds of blocks leave every letter in its place; anything else is writing.
      if (!jump && !transaction.steps.some((step) => step instanceof ReplaceStep)) return;
      clearTimeout(timer);
      pointer = null;
      clearNow();
    };
    const blur = ({ event }: { event: FocusEvent }) => {
      if (document.activeElement === dom || (event.relatedTarget instanceof Node && host.current?.contains(event.relatedTarget))) return;
      clearTimeout(timer);
      clearNow();
    };
    editor.on("selectionUpdate", moved);
    editor.on("transaction", changed);
    editor.on("blur", blur);
    return () => {
      on.abort();
      clearTimeout(timer);
      editor.off("selectionUpdate", moved);
      editor.off("transaction", changed);
      editor.off("blur", blur);
      openAt.current = null;
      preview.current = null;
      drawn.remove();
      shade(editor, null);
    };
  }, [editor, openAt]);

  const range = spot?.range ?? null;
  useEffect(() => {
    if (editor.isDestroyed) return;
    const { dom } = editor.view;
    if (open) dom.dataset.ringOpen = editor.state.selection.$from.parent.type.name === "heading" ? "heading" : "text";
    else delete dom.dataset.ringOpen;
    const draw = () => shade(editor, range, { rest: !!open, text: !looked?.mark });
    if (range) preview.current?.show(range, looked);
    draw();
    // A drawn preview or a chosen tool replaces the pieces of text the shade stood on.
    editor.on("transaction", draw);
    return () => { editor.off("transaction", draw); };
  }, [editor, range, open, looked]);

  if (!spot || editor.isDestroyed) return null;
  return createPortal(
    <div ref={host} data-editor-ring="">
      <ToolRing key={spot.id} label={t.label} items={spot.items} place={place} open={open} onOpenChange={change} onPreview={setLooked} onPick={pick}
        makeRoom={(px) => { const box = scrollBoxOf(editor.view.dom); if (box) box.scrollTop += px; else window.scrollBy(0, px); }} />
    </div>,
    document.body,
  );
}
