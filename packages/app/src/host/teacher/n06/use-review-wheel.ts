import { useEffect, useRef, type RefObject } from "react";

export type ReviewWheel = { id: string; word: string; start: number; x: number; y: number };

function hit(root: HTMLElement, node: Node | null, offset: number, x?: number, y?: number): ReviewWheel | null {
  const block = node?.parentElement?.closest<HTMLElement>("[data-node-id]");
  if (!node || node.nodeType !== Node.TEXT_NODE || !block?.dataset.nodeId || !root.contains(block)) return null;
  if (node.parentElement?.closest("button,a,input,select,textarea,[data-atom],h1,h2,h3,h4")) return null;
  for (const token of (node.textContent ?? "").matchAll(/[\p{L}\d][\p{L}\p{M}\d]*(?:[.,-][\p{L}\d][\p{L}\p{M}\d]*)*/gu)) {
    const word = token[0];
    if (offset < token.index || offset > token.index + word.length) continue;
    const range = document.createRange();
    range.setStart(node, token.index);
    range.setEnd(node, token.index + word.length);
    const rect = range.getBoundingClientRect();
    // Hit testing also returns the nearest word for whitespace far beyond the last glyph.
    if (x !== undefined && y !== undefined && !Array.from(range.getClientRects()).some(r =>
      x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) return null;
    range.selectNodeContents(block);
    range.setEnd(node, token.index);
    return { id: block.dataset.nodeId, word, start: range.toString().length,
      x: x ?? rect.left + rect.width / 2, y: y ?? rect.top + rect.height / 2 };
  }
  return null;
}

/** Never replace the reader's selection. Native text selection, scrolling and context menus take priority. */
export function useReviewWheel(manuscript: RefObject<HTMLElement | null>, enabled: boolean,
  open: (target: ReviewWheel, active: () => boolean) => void) {
  const latest = useRef(open);
  useEffect(() => { latest.current = open; });
  useEffect(() => {
    const root = manuscript.current;
    if (!root || !enabled) return;
    let pending: PointerEvent | null = null;
    let timer: number | undefined;
    let generation = 0;
    const cancel = () => { ++generation; pending = null; window.clearTimeout(timer); };
    const selection = () => { if (!window.getSelection()?.isCollapsed) cancel(); };
    const show = (target: ReviewWheel | null) => {
      if (!target || !window.getSelection()?.isCollapsed || document.querySelector("dialog[open]")) return;
      const request = ++generation;
      latest.current(target, () => request === generation && root.isConnected);
    };
    const down = (e: PointerEvent) => {
      cancel();
      if (!e.isPrimary || e.button !== 0 || !window.getSelection()?.isCollapsed || !(e.target instanceof Element)
        || !e.target.closest("[data-node-id]")) return;
      pending = e;
      timer = window.setTimeout(() => {
        pending = null;
        const { clientX: x, clientY: y } = e;
        const caret = document.caretPositionFromPoint?.(x, y);
        const range = !caret && document.caretRangeFromPoint?.(x, y);
        if (caret) show(hit(root, caret.offsetNode, caret.offset, x, y));
        else if (range) show(hit(root, range.startContainer, range.startOffset, x, y));
      }, 540);
    };
    const move = (e: PointerEvent) => {
      if (pending && Math.hypot(e.clientX - pending.clientX, e.clientY - pending.clientY) > 9) cancel();
    };
    const up = () => { if (pending) cancel(); };
    const key = (e: KeyboardEvent) => {
      cancel();
      const s = window.getSelection();
      if (e.key !== "Enter" || !e.altKey || e.repeat || e.defaultPrevented || !s?.isCollapsed) return;
      const target = hit(root, s.focusNode, s.focusOffset);
      if (target) { e.preventDefault(); show(target); }
    };
    const events = new AbortController();
    const options = { signal: events.signal };
    // A second finger can land outside the manuscript. A pinch or viewport
    // shift must also invalidate an action waiting for the saved settings.
    window.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || !(e.target instanceof Node) || !root.contains(e.target)) cancel();
    }, { ...options, capture: true });
    window.visualViewport?.addEventListener("resize", cancel, options);
    window.visualViewport?.addEventListener("scroll", cancel, options);
    root.addEventListener("pointerdown", down, options);
    root.addEventListener("keydown", key, options);
    window.addEventListener("pointermove", move, options);
    window.addEventListener("pointerup", up, options);
    for (const type of ["pointercancel", "blur", "contextmenu", "resize"]) window.addEventListener(type, cancel, options);
    document.addEventListener("selectionchange", selection, options);
    document.addEventListener("scroll", cancel, { ...options, capture: true });
    return () => { cancel(); events.abort(); };
  }, [enabled, manuscript]);
}
