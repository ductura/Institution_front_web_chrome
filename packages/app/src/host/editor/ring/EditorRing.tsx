"use client";

// ED-KRUG-01: the dot beside the pointer and the ring of tools it opens, on the student's sheet (ductura/.github,
// prototipovi/editor-krug). A click only puts the caret: the sentence round it is shaded, never selected. The dot
// stands where the mouse was let go and stays by that place of the sheet; for a selection made with the keys it
// stands at its end, and Tab goes to it; so it does for an empty line the caret came to by the keys (ED-KRUG-02). The first change of the text takes it away.
import "./ring.css";

import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";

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
type Spot = Point & { readonly id: number; readonly press: Press | null; readonly range: Span; readonly items: readonly RingItem[] };
/** Where the pointer was pressed: the place in the document (null outside of it), and whether by a finger. */
type Press = { readonly pos: number | null; readonly touch: boolean };
/** Opens the ring for a right click of the mouse in the text; false for any other way to the menu, or when no ring stands there. */
export type OpenRingAt = (event: MouseEvent) => boolean;
type Props = { editor: Editor; work: RingWork; open: RingOpen; onOpenChange: (open: RingOpen) => void; openAt: RefObject<OpenRingAt | null> };

export function EditorRing({ editor, work, open, onOpenChange, openAt }: Props) {
  const toast = useStudentToast();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [looked, setLooked] = useState<RingItem | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<RingPreview | null>(null);
  const count = useRef(0);

  const clear = () => {
    setSpot(null);
    setLooked(null);
    onOpenChange(false);
  };
  /**
   * The tools for the text the student is in. A table's cell, a caption and the other fields on the sheet take the
   * focus and leave the editor's selection where it was, so the selection counts only with the focus in the text
   * itself (or in the ring), and only when it stands where the pointer was pressed. One letter to spare on each side:
   * a press between two sentences.
   */
  const toolsAt = (press: Press | null) => {
    if (editor.isDestroyed) return null;
    const active = document.activeElement;
    if (active !== editor.view.dom && !host.current?.contains(active)) return null;
    const tools = ringTools(editor, work);
    if (!tools || !press) return tools;
    return press.pos !== null && press.pos >= tools.range.from - 1 && press.pos <= tools.range.to + 1 ? tools : null;
  };
  /** The dot at a place of the window; `same` keeps it where it is and only reads the text again. */
  const put = (at: Point, press: Press | null, same = false): boolean => {
    const tools = toolsAt(press);
    if (!tools) { clear(); return false; }
    const { dom } = editor.view;
    const sheet = dom.getBoundingClientRect();
    const zoom = cssZoomOf(dom);
    // Counted here, not from the old dot: React may draw this one before it takes the old one away, and a number that
    // then changed would make a new button, without the focus.
    const next = count.current += 1;
    setSpot((old) => ({ ...tools, press, x: (at.x - sheet.x) / zoom, y: (at.y - sheet.y) / zoom, id: same && old ? old.id : next }));
    return true;
  };
  const change = (next: RingOpen) => {
    if (!next) { onOpenChange(false); return; }
    // What the work can take is read when the ring opens, not when the dot came.
    const tools = spot && toolsAt(spot.press);
    if (!tools) { clear(); return; }
    setSpot({ ...spot, ...tools });
    onOpenChange(next);
  };
  const pick = (item: RingItem) => {
    if (!spot) return;
    preview.current?.show(spot.range, null);
    setLooked(null);
    if (!toolsAt(spot.press) || !applyTool(editor, work, spot.range, item)) toast(t.gone, "error");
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
  /** The dot of a selection made with the keys: the only one Tab goes to. */
  const keysDot = useEffectEvent(() => (spot && !spot.press ? host.current?.querySelector("button") : null));
  const byRightClick = useEffectEvent((at: Point, press: Press) => {
    if (!put(at, press)) return false;
    onOpenChange("pointer");
    return true;
  });
  useEffect(() => {
    if (editor.isDestroyed) return;
    const { dom } = editor.view;
    const drawn = ringPreview(editor, () => { if (hasSpot()) { stop(); clearNow(); } });
    preview.current = drawn;
    const on = new AbortController();
    const { signal } = on;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Puts the dot of a selection made with the keys, while it waits for the timer. */
    let due: (() => void) | null = null;
    const stop = () => { clearTimeout(timer); due = null; };
    let down = false;
    /** Where the mouse was let go; null once the keys move the selection. */
    let pointer: Point | null = null;
    let press: Press = { pos: null, touch: false };
    /** A finger held in the text opened the menu: no dot until the next press or key. */
    let held = false;
    const pressAt = (event: MouseEvent, touch: boolean): Press =>
      ({ pos: editor.view.posAtCoords({ left: event.clientX, ["top"]: event.clientY })?.pos ?? null, touch }); // ["top"]: see the API scanner
    /** The last thing pressed was the mouse: Shift+F10 in the text gives a menu event with a place too. */
    let mouse = false;
    /** The caret was moved by a key and nothing was written by it: Enter alone brings no dot. */
    let keyed = false;
    openAt.current = (event) => {
      if (!mouse) return false;
      stop();
      pointer = besidePointer(event);
      press = pressAt(event, false);
      return byRightClick(pointer, press);
    };

    dom.addEventListener("pointerdown", (event) => {
      stop();
      pointer = null;
      keyed = false;
      held = false;
      down = event.button === 0;
      mouse = event.pointerType !== "touch";
      press = pressAt(event, !mouse);
      clearNow();
    }, { signal, capture: true });
    dom.addEventListener("contextmenu", () => {
      if (mouse || !down) return;
      held = true;
      down = false;
      stop();
      clearNow();
    }, { signal, capture: true });
    window.addEventListener("pointerup", (event) => {
      if (!down) return;
      down = false;
      const at = besidePointer(event);
      pointer = at;
      // The editor reads the click's selection after the release.
      timer = setTimeout(() => putNow(at, press), 0);
    }, { signal, capture: true });
    window.addEventListener("pointercancel", () => { down = false; }, { signal, capture: true });
    dom.addEventListener("keydown", () => { pointer = null; keyed = true; mouse = false; held = false; }, { signal, capture: true });
    // After the sheet's own keys: Tab goes to the dot of a selection made with the keys, where the text has no use for
    // it. After a click it does what it did without the ring.
    // On an empty line the sheet only holds the focus on Tab (`blockStartTab`) and nothing is written.
    const idle = () => { const { parent } = editor.state.selection.$from; return parent.type.name === "paragraph" && parent.content.size === 0; };
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Tab" || event.ctrlKey || event.altKey || event.metaKey) return;
      // A Tab pressed before the dot is shown is for that dot too: without this it would do nothing.
      if (due && !event.shiftKey && (!event.defaultPrevented || idle()) && event.target === dom) {
        const put = due;
        stop();
        flushSync(put);
      }
      const dot = host.current?.querySelector("button");
      if (!dot) return;
      if (document.activeElement === dot) {
        // The dot stands at the end of the page, but in the order of keys it follows the text.
        dom.focus({ preventScroll: true });
        if (event.shiftKey) event.preventDefault();
      } else if (!event.shiftKey && (!event.defaultPrevented || idle()) && event.target === dom && keysDot()) {
        dot.focus({ preventScroll: true });
        if (document.activeElement === dot) event.preventDefault();
      }
    }, { signal });

    const moved = () => {
      if (down || held) return;
      stop();
      if (pointer) { putNow(pointer, press, hasSpot()); return; }
      clearNow();
      const { empty, $from } = editor.state.selection;
      if (empty && !(keyed && $from.parent.content.size === 0)) return;
      due = () => {
        due = null;
        if (editor.isDestroyed || !editor.view.hasFocus()) return;
        try {
          const end = editor.view.coordsAtPos(editor.state.selection.to, -1);
          putNow({ x: end.right + 16, y: end.bottom + 16 }, null);
        } catch { /* not drawn yet: no dot */ }
      };
      timer = setTimeout(due, DELAY_MS);
    };
    const changed = ({ transaction }: { transaction: Transaction }) => {
      const jump = transaction.getMeta(QUIET_SELECTION);
      // Marks and kinds of blocks leave every letter in its place; anything else is writing.
      if (!jump && !transaction.steps.some((step) => step instanceof ReplaceStep)) return;
      stop();
      pointer = null;
      keyed = false;
      clearNow();
    };
    const blur = ({ event }: { event: FocusEvent }) => {
      if (document.activeElement === dom || (event.relatedTarget instanceof Node && host.current?.contains(event.relatedTarget))) return;
      stop();
      clearNow();
    };
    // A tap gives the focus only after the finger is lifted, and may leave the caret where it was.
    const focus = () => { if (pointer && !hasSpot()) moved(); };
    editor.on("selectionUpdate", moved);
    editor.on("focus", focus);
    editor.on("transaction", changed);
    editor.on("blur", blur);
    return () => {
      on.abort();
      stop();
      editor.off("selectionUpdate", moved);
      editor.off("focus", focus);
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
    // The one place that draws the preview and takes it back: with the place gone, however it went, nothing is drawn.
    preview.current?.show(range, looked);
    draw();
    // A drawn preview or a chosen tool replaces the pieces of text the shade stood on.
    editor.on("transaction", draw);
    return () => { editor.off("transaction", draw); };
  }, [editor, range, open, looked]);

  if (!spot || editor.isDestroyed) return null;
  return createPortal(
    <div ref={host} data-editor-ring=""
      // The ring opened with the keyboard holds the focus: when that goes to another part of the page, the ring goes too.
      onBlur={({ relatedTarget: to }) => { if (to instanceof Node && !host.current?.contains(to) && !editor.view.dom.contains(to)) clear(); }}>
      <ToolRing key={spot.id} label={t.label} items={spot.items} place={place} touch={spot.press?.touch} open={open} onOpenChange={change} onPreview={setLooked} onPick={pick}
        makeRoom={(px) => { const box = scrollBoxOf(editor.view.dom); if (box) box.scrollTop += px; else window.scrollBy(0, px); }} />
    </div>,
    document.body,
  );
}
