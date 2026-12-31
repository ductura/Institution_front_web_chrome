"use client";

// ED-KRUG-01: the dot beside the pointer and the ring of tools it opens, on the student's sheet (ductura/.github,
// prototipovi/editor-krug). A click only puts the caret: the sentence round it is shaded, never selected. The dot
// stands where the mouse was let go and stays by that place of the sheet; for a selection made with the keys it
// stands at its end, and Tab goes to it; so it does for an empty line the caret came to by the keys (ED-KRUG-02). The first change of the text takes it away.
// In a cell of a table the dot comes by the pointer only, for that cell and its table (ED-KRUG-02): Tab goes to the
// next cell there, and the keys have their own ways (Ctrl+Alt with arrows, and the menu of Shift+F10).
import "./ring.css";

import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { NodeSelection } from "@tiptap/pm/state";
import { ReplaceStep } from "@tiptap/pm/transform";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";

import { besidePointer, cssZoomOf, ToolRing, type RingItem, type RingOpen, type RingPlace } from "@ductura/ui";

import { OglButton, OglField, OglFoot, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { onlyChapterKey } from "../left/only-chapter";
import { atObjectEdge, GAP_INSERTION, writeAtObjectEdge } from "../../../../../editor-core/src/editor/block-gap";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { scrollBoxOf } from "../ogl-alati/TypewriterHost";
import { DELAY_MS, QUIET_SELECTION } from "../selection-bubble/bubble-model";
import type { Span } from "../selection-bubble/selection-unit";
import { QuickTableGrid, quickTableOrigin, type TableOrigin } from "../table/QuickTableGrid";
import { cellOfTarget, tableInUse } from "../table/table-edit";
import { applyBlockTool, BLOCK_RING_EVENT, blockTools, selectBlock, type BlockRingRequest } from "./block-tools";
import { ringHr as t } from "./messages.hr";
import { ALL, CUSTOMISE, MAX_FAVOURITES, choices, chooseSlot, favourites, firstRing, readPreferences, ringContext, savePreferences, type RingPreferences } from "./ring-preferences";
import { ringPreview, shade, type RingPreview } from "./ring-preview";
import { applyCellTool, applyTool, cellTools, insertRingTable, ringRange, ringTools, type RingTools, type RingWork } from "./ring-tools";

type Point = { readonly x: number; readonly y: number };
/** `x` and `y` are from the sheet's corner in its own px, so the place holds when the sheet scrolls or is zoomed. */
type Spot = Point & { readonly id: number; readonly gapInsertion: boolean; readonly press: Press | null } & RingTools;
/** Where the pointer was pressed: the place in the document (null outside of it), whether by a finger, and whether in a cell. */
type Press = { readonly pos: number | null; readonly touch: boolean; readonly cell: boolean; readonly block?: number };
/** Opens the ring for a right click of the mouse in the text; false for any other way to the menu, or when no ring stands there. */
export type OpenRingAt = (event: MouseEvent) => boolean;
const cellAt = (editor: Editor, { cell }: RingTools) =>
  cell && (tableInUse(editor)?.grid.querySelector<HTMLElement>(`[data-row="${cell.row}"][data-col="${cell.column}"]`) ?? null);
type Props = { editor: Editor; work: RingWork; open: RingOpen; onOpenChange: (open: RingOpen) => void; openAt: RefObject<OpenRingAt | null> };

function RingSettings({ tools, prefs, onSave, onClose }: {
  tools: RingTools; prefs: RingPreferences; onSave: (ids: string[]) => void; onClose: () => void;
}) {
  const offer = choices(tools);
  const [slots, setSlots] = useState(() => {
    const current = favourites(tools, prefs);
    return offer.slice(0, MAX_FAVOURITES).map((_, i) => current[i]?.id ?? "");
  });
  const chosen = slots.filter(Boolean);
  return (
    <OglModal title={t.titles[ringContext(tools)]} onClose={onClose}>
      <OglNote>{t.help}</OglNote>
      {slots.map((id, i) => (
        <OglField key={i} name={t.slot(i + 1)}>
          <select value={id} onChange={event => setSlots(chooseSlot(slots, i, event.currentTarget.value))}>
            <option value="">{t.unused}</option>
            {offer.map(item => <option key={item.id} value={item.id}>{item.name ?? item.label}</option>)}
          </select>
        </OglField>
      ))}
      <p role="status">{chosen.length ? "" : t.atLeastOne}</p>
      <OglFoot>
        <OglButton kind="quiet" onClick={() => onSave([])}>{t.reset}</OglButton>
        <OglButton kind="primary" disabled={!chosen.length} onClick={() => onSave(chosen)}>{t.save}</OglButton>
      </OglFoot>
    </OglModal>
  );
}

/** How far right the drawing of a block reaches: a short paragraph ends long before its own box does. */
function inkRight(node: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(node);
  const rects = Array.from(range.getClientRects?.() ?? []);
  return rects.length ? Math.max(...rects.map((rect) => rect.right)) : node.getBoundingClientRect().right;
}

export function EditorRing({ editor, work, open, onOpenChange, openAt }: Props) {
  const toast = useStudentToast();
  const [spot, setSpot] = useState<Spot | null>(null);
  const [prefs, setPrefs] = useState(() => readPreferences());
  const [gridOrigin, setGridOrigin] = useState<TableOrigin | null>(null);
  const [settings, setSettings] = useState<RingTools | null>(null);
  const items = useMemo(() => spot ? firstRing(spot, prefs) : [], [spot, prefs]);
  const [looked, setLooked] = useState<RingItem | null>(null);
  const [said, setSaid] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const preview = useRef<RingPreview | null>(null);
  const count = useRef(0);

  const clear = () => {
    setSpot(null);
    setLooked(null);
    onOpenChange(false);
  };
  /**
   * The tools for the text, or for the cell, the student is in. A table's cell, a caption and the other fields on the sheet take the
   * focus and leave the editor's selection where it was, so the selection counts only with the focus in the text
   * itself (or in the ring), and only when it stands where the pointer was pressed. One letter to spare on each side:
   * a press between two sentences.
   */
  const toolsAt = (press: Press | null): RingTools | null => {
    if (editor.isDestroyed) return null;
    const active = document.activeElement;
    if (press?.cell) {
      const inCell = active && editor.view.dom.contains(active) && cellOfTarget(active);
      // Several chosen cells have the bar of the table; the ring is for one.
      return inCell || host.current?.contains(active) ? (editor.view.dom.querySelectorAll('[data-atom="table"] [aria-selected="true"]').length > 1 ? null : cellTools(editor, work.version)) : null;
    }
    if (active !== editor.view.dom && !host.current?.contains(active)) return null;
    if (press?.block !== undefined) return blockTools(editor, work, press.block);
    // ED-POB-77.c: a footnote picked with the keys has the ring of its own tools.
    const { selection } = editor.state;
    if (selection instanceof NodeSelection && selection.node.type.name === "footnote") return blockTools(editor, work, selection.from);
    const tools = ringTools(editor, work);
    if (!tools || !press) return tools;
    return press.pos !== null && press.pos >= tools.range.from - 1 && press.pos <= tools.range.to + 1 ? tools : null;
  };
  /** The dot at a place of the window; `same` keeps it where it is and only reads the text again. */
  const put = (at: Point, press: Press | null, same = false, gapInsertion = false): boolean => {
    const tools = toolsAt(press);
    if (!tools) { clear(); return false; }
    setSaid("");
    const { dom } = editor.view;
    const sheet = dom.getBoundingClientRect();
    const zoom = cssZoomOf(dom);
    // Counted here, not from the old dot: React may draw this one before it takes the old one away, and a number that
    // then changed would make a new button, without the focus.
    const next = count.current += 1;
    setSpot((old) => ({ ...tools, press, gapInsertion, x: (at.x - sheet.x) / zoom, y: (at.y - sheet.y) / zoom, id: same && old ? old.id : next }));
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
    if (item.id === "table-grid") {
      const current = toolsAt(spot.press);
      const origin = current && current.range.from === spot.range.from && current.range.to === spot.range.to
        && current.items.some(tool => tool.id === item.id) && quickTableOrigin(editor);
      if (origin) setGridOrigin(origin);
      else toast(t.gone, "error");
      clear();
      return;
    }
    if (item.id === CUSTOMISE) {
      const current = toolsAt(spot.press);
      if (current && ringContext(current) === ringContext(spot)) {
        // A keyboard-opened ring takes focus with it when unmounted. Return to the editing surface first.
        if (host.current?.contains(document.activeElement)) (cellAt(editor, spot) ?? editor.view.dom).focus({ preventScroll: true });
        setSettings(current);
      }
      clear();
      return;
    }
    if (spot.press?.block !== undefined) {
      if (!toolsAt(spot.press) || !applyBlockTool(editor, work, spot.press.block, spot, item)) toast(t.gone, "error");
      return;
    }
    if (spot.cell) {
      const done = toolsAt(spot.press) && applyCellTool(editor, spot, item, work.version);
      if (done) setSaid(done); else toast(t.goneCell, "error");
      return;
    }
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
    const floor = seen ? { floor: seen.bottom } : {};
    if (spot.cell) {
      const box = cellAt(editor, spot)?.getBoundingClientRect();
      return box ? { x, y, textStart: box.y, textEnd: box.bottom, left: paper.left, right: paper.right, ceiling: seen?.y ?? 0, ...floor } : null;
    }
    const block = spot.press?.block;
    if (block !== undefined) {
      const node = editor.view.nodeDOM(block);
      const box = node instanceof HTMLElement ? node.getBoundingClientRect() : null;
      return box ? { x, y, textStart: box.top, textEnd: box.bottom, textRight: inkRight(node as HTMLElement), left: paper.left, right: paper.right, ceiling: seen?.y ?? 0, ...floor } : null;
    }
    const range = ringRange(editor.state);
    if (!range) return null;
    try {
      const [from, to] = [editor.view.coordsAtPos(range.from), editor.view.coordsAtPos(range.to, -1)];
      return { x, y, textStart: from.top, textEnd: to.bottom, left: paper.left, right: paper.right, ceiling: seen?.y ?? 0, ...floor };
    } catch {
      return null;
    }
  };

  const putNow = useEffectEvent(put);
  const clearNow = useEffectEvent(clear);
  const hasSpot = useEffectEvent(() => spot !== null);
  /** The dot of a selection made with the keys: the only one Tab goes to. */
  const keysDot = useEffectEvent(() => (spot && !spot.press ? host.current?.querySelector("button") : null));
  const byBlock = useEffectEvent((at: Point, press: Press, keyboard: boolean) => {
    if (!put(at, press)) return;
    onOpenChange(keyboard ? "keyboard" : "pointer");
  });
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
    let press: Press = { pos: null, touch: false, cell: false };
    /** A finger held in the text opened the menu: no dot until the next press or key. */
    let held = false;
    const pressAt = (event: MouseEvent, touch: boolean): Press =>
      ({ pos: editor.view.posAtCoords({ left: event.clientX, ["top"]: event.clientY })?.pos ?? null, touch, cell: cellOfTarget(event.target) !== null }); // ["top"]: see the API scanner
    /** The last thing pressed was the mouse: Shift+F10 in the text gives a menu event with a place too. */
    let mouse = false;
    /** The caret was moved by a key and nothing was written by it: Enter alone brings no dot. */
    let keyed = false;
    let gapInsertion = false;
    // ED-POB-77: the handle of a block, and Ctrl+Alt+Enter in the text, open the ring of that block.
    const openBlock = ({ pos, x, y, keyboard }: BlockRingRequest) => {
      if (!editor.isEditable) return;
      dom.focus({ preventScroll: true });
      if (!selectBlock(editor, pos)) return;
      stop();
      pointer = null;
      press = { pos: null, touch: false, cell: false, block: pos };
      byBlock({ x, y }, press, keyboard);
    };
    dom.addEventListener(BLOCK_RING_EVENT, (event) => openBlock((event as CustomEvent<BlockRingRequest>).detail), { signal });
    dom.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || !event.altKey || !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
      const { $from } = editor.state.selection;
      const at = editor.state.selection instanceof NodeSelection ? editor.state.selection.from : $from.depth > 0 ? $from.before(1) : null;
      if (at === null) return;
      event.preventDefault();
      const node = editor.view.nodeDOM(at);
      const box = (node instanceof HTMLElement ? node : dom).getBoundingClientRect();
      openBlock({ pos: at, x: box.left, y: box.top + 8, keyboard: true });
    }, { signal });
    openAt.current = (event) => {
      if (!mouse) return false;
      stop();
      pointer = besidePointer(event);
      press = pressAt(event, false);
      return byRightClick(pointer, press);
    };

    // Only the bare margin beside the first/last object. Never a footer action,
    // a table control, an image or its grip. Interior gaps belong to ProseMirror.
    const article = dom.closest<HTMLElement>("article");
    const bareEdge = (event: MouseEvent) => {
      if (!(event.target instanceof HTMLElement) || event.defaultPrevented || event.button !== 0 ||
          event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || editor.isDestroyed) return null;
      const first = event.target.matches(".ductura-page-gap__h");
      if (!first && event.target !== dom.parentElement) return null;
      const box = dom.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX < box.right && !onlyChapterKey(editor.state) ? first : null;
    };
    // A drag from text to the margin sends click to their common ancestor (the surface).
    // Only a press at the same edge that stayed there can create a line.
    let edge: { start: PointerEvent; first: boolean; doc: typeof editor.state.doc } | null = null;
    const movedAway = (start: PointerEvent, event: MouseEvent) =>
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 4;
    article?.addEventListener("pointerdown", event => {
      const first = bareEdge(event);
      edge = event.isPrimary && first !== null && atObjectEdge(editor.view, first, event.clientY)
        ? { start: event, first, doc: editor.state.doc } : null;
    }, { signal, capture: true });
    article?.addEventListener("pointermove", event => {
      if (edge && movedAway(edge.start, event)) edge = null;
    }, { signal, capture: true });
    article?.addEventListener("pointercancel", () => { edge = null; }, { signal });
    article?.addEventListener("click", event => {
      const pending = edge;
      edge = null;
      if (!pending || event.target !== pending.start.target || movedAway(pending.start, event) ||
          bareEdge(event) !== pending.first || pending.doc !== editor.state.doc) return;
      writeAtObjectEdge(editor.view, pending.first, event.clientY);
    }, { signal });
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
    // A cell takes and gives the focus without a word from the editor; a finger gives it one only after it is lifted.
    dom.addEventListener("focusin", (event) => { if (pointer && press.cell && !hasSpot() && cellOfTarget(event.target)) putNow(pointer, press); }, { signal });
    dom.addEventListener("focusout", (event) => {
      if (!press.cell || document.activeElement === event.target || (event.relatedTarget instanceof Node && host.current?.contains(event.relatedTarget))) return;
      clearNow();
    }, { signal });
    dom.addEventListener("keydown", (event) => {
      if (press.cell) {
        // As in the text: a key that neither writes nor moves the cursor leaves the ring, and its preview, as they are.
        if (["Shift", "Control", "Alt", "Meta"].includes(event.key) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c")) return;
        clearNow();
      }
      press = { pos: null, touch: false, cell: false }; pointer = null; keyed = true; mouse = false; held = false;
    }, { signal, capture: true });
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
      const gap = gapInsertion;
      gapInsertion = false;
      if (empty && !((keyed || gap) && $from.parent.content.size === 0)) return;
      due = () => {
        due = null;
        if (editor.isDestroyed || !editor.view.hasFocus()) return;
        try {
          const end = editor.view.coordsAtPos(editor.state.selection.to, -1);
          putNow({ x: end.right + 16, y: end.bottom + 16 }, null, false, gap);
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
      gapInsertion = transaction.getMeta(GAP_INSERTION) === true;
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
  const cell = spot?.cell;
  useEffect(() => {
    if (editor.isDestroyed) return;
    const { dom } = editor.view;
    if (open) dom.dataset.ringOpen = !cell && editor.state.selection.$from.parent.type.name === "heading" ? "heading" : "text";
    else delete dom.dataset.ringOpen;
    const draw = () => shade(editor, range, { rest: !!open, text: !cell && !looked?.mark });
    // The one place that draws the preview and takes it back: with the place gone, however it went, nothing is drawn.
    preview.current?.show(range, looked, !!cell);
    const one = cell && range && cellAt(editor, { range, cell, items: [] });
    one?.setAttribute("data-ring-cell", "");
    draw();
    // A drawn preview or a chosen tool replaces the pieces of text the shade stood on.
    editor.on("transaction", draw);
    return () => { editor.off("transaction", draw); one?.removeAttribute("data-ring-cell"); };
  }, [editor, range, cell, open, looked]);

  const status = <p role="status" style={{ position: "fixed", insetBlockStart: 0, inlineSize: 1, blockSize: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{said}</p>;
  if (editor.isDestroyed) return null;
  if (gridOrigin) return <QuickTableGrid origin={gridOrigin} editor={editor} enabled={editor.isEditable}
    insert={(rows, columns) => insertRingTable(editor, rows, columns)} onClose={() => setGridOrigin(null)} />;
  if (settings) return <RingSettings tools={settings} prefs={prefs} onClose={() => setSettings(null)}
    onSave={ids => {
      setPrefs(savePreferences(ringContext(settings), ids, prefs));
      setSettings(null);
    }} />;
  if (!spot && said === "") return null;
  // The status stands, empty, before there is something to say: a reader hears a change, not a new line that is already full.
  // Fixed at the top: under the page it would make the page longer, and the sheet would move.
  return createPortal(<>
    {status}
    {spot && <div ref={host} data-editor-ring=""
      // The ring opened with the keyboard holds the focus: when that goes to another part of the page, the ring goes too.
      onBlur={({ relatedTarget: to }) => { if (to instanceof Node && !host.current?.contains(to) && !editor.view.dom.contains(to)) clear(); }}>
      <ToolRing key={spot.id} gapInsertion={spot.gapInsertion} label={t.label} items={items} place={place} touch={spot.press?.touch} open={open} onOpenChange={change} onPreview={item => setLooked(item?.id === ALL || item?.id === CUSTOMISE ? null : item)} onPick={pick}
        makeRoom={(px) => { const box = scrollBoxOf(editor.view.dom); if (box) box.scrollTop += px; else window.scrollBy(0, px); }} />
    </div>}
  </>, document.body,
  );
}
