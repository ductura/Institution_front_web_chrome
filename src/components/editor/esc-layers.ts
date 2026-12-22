import { useEffect, useRef } from "react";

/**
 * One layered Esc for the editor, as in the sample paper (ogledni-rad app.js,
 * the keydown handler): every open layer (menu, popover, bubble, tour ...)
 * takes its own Esc first, the innermost one first, one layer per press. Only
 * when no layer is open does Esc do the final step (focus mode off, reading
 * off, then leave the sheet by blurring it). Closing a layer returns the focus
 * to the element that opened it.
 *
 * Layers run in the capture phase on `window`, so the innermost layer wins over
 * any other Esc handler on the page. Final steps run in the bubble phase on
 * `window`, after the page's own handlers, and only for an Esc nobody took
 * (`defaultPrevented`).
 */

interface Layer {
  close: () => void;
  opener: HTMLElement | null;
}

const layers: Layer[] = [];
const finals: Array<() => boolean> = [];
let installed = 0;

function isEscape(event: KeyboardEvent): boolean {
  return event.key === "Escape" && !event.isComposing;
}

function onCapture(event: KeyboardEvent): void {
  if (!isEscape(event)) return;
  const layer = layers.pop();
  if (!layer) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  layer.close();
  const { opener } = layer;
  if (opener && opener.isConnected && opener !== document.body) opener.focus();
}

function onBubble(event: KeyboardEvent): void {
  if (!isEscape(event) || event.defaultPrevented || layers.length > 0) return;
  if (document.querySelector("dialog:modal")) return;
  for (const step of [...finals]) {
    if (step()) {
      event.preventDefault();
      return;
    }
  }
}

function install(): () => void {
  if (installed++ === 0) {
    window.addEventListener("keydown", onCapture, true);
    window.addEventListener("keydown", onBubble);
  }
  return () => {
    if (--installed === 0) {
      window.removeEventListener("keydown", onCapture, true);
      window.removeEventListener("keydown", onBubble);
    }
  };
}

/** Opens a layer on top of the stack. `opener` defaults to the focused element. Returns a disposer (call it when the layer closes by other means). */
export function openEscLayer(close: () => void, opener: HTMLElement | null = document.activeElement as HTMLElement | null): () => void {
  const layer: Layer = { close, opener };
  layers.push(layer);
  const uninstall = install();
  return () => {
    const at = layers.indexOf(layer);
    if (at >= 0) layers.splice(at, 1);
    uninstall();
  };
}

/** A final step for an Esc no layer took; return true when it did something (later steps then stay quiet). Earlier registered steps run first. */
export function addEscFinal(step: () => boolean): () => void {
  finals.push(step);
  const uninstall = install();
  return () => {
    const at = finals.indexOf(step);
    if (at >= 0) finals.splice(at, 1);
    uninstall();
  };
}

/** Number of open layers (tests and the final step). */
export function escLayerCount(): number {
  return layers.length;
}

/** Registers a layer while `open` is true; Esc calls `close` and restores the focus to the opener. */
export function useEscLayer(open: boolean, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  // Read during render, before the layer's own content takes the focus.
  const opener = useRef<HTMLElement | null>(null);
  const was = useRef(false);
  if (open && !was.current) opener.current = document.activeElement as HTMLElement | null;
  was.current = open;
  useEffect(() => {
    if (!open) return undefined;
    return openEscLayer(() => latest.current(), opener.current);
  }, [open]);
}
