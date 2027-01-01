import { useLayoutEffect, useRef } from "react";

/**
 * One layered Esc for the student's editor, as in the sample paper (ogledni-rad app.js, the keydown handler:
 * modal, overlay, #bubble, focus, reading, then `ed.blur()`): every open layer takes its own Esc, the innermost
 * first, one layer per press, and the focus goes back to what opened it. Only with nothing open does Esc do the
 * final step (`addEscFinal`, see useSheetEsc).
 *
 * - A layer (menu, popover, bubble, tour) is taken in the capture phase on `window`, before any other handler.
 * - A `background` layer (the find row, a reading aloud) stays open while the person works elsewhere, so it gives way
 *   to whatever has the focus: it is taken in the bubble phase, and only when nobody used the key.
 * - A modal `<dialog>` opened over a layer keeps its own native Esc.
 * - An Esc that belongs to an IME composition closes nothing, and a held key closes one layer only.
 *
 * Components without a layer keep their own handlers: with nothing registered this module does nothing.
 */

export interface EscLayerOptions {
  background?: boolean;
  /** A background layer that is not part of any dialog: every open modal dialog takes the Esc before it. */
  behindDialogs?: boolean;
  /** The layer is a `Popover` of @ductura/ui, which also listens on the document: it must not see a modal's Esc. */
  popover?: boolean;
  /** Where the focus goes back; by default the element that had it when the layer opened. `false` leaves it alone. */
  returnTo?: (() => HTMLElement | null) | false;
}

interface Layer extends EscLayerOptions {
  close: () => void;
  openedBy: Element | null;
  /** The modal dialogs already open under the layer. */
  modals: Set<Element>;
}

type EscFinal = (event: KeyboardEvent) => boolean;
type Key = Pick<KeyboardEvent, "defaultPrevented">;

const layers: Layer[] = [];
const finals: EscFinal[] = [];
let installed = 0;

const openModals = () => Array.from(document.querySelectorAll("dialog:modal"));
/** Safari sends the key that ends a composition with `isComposing` false and the code 229. */
const composing = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

/** Keys that ProseMirror marked as handled only because it swallows every Esc in the sheet. */
const unusedBySheet = new WeakSet<object>();
const taken = new WeakSet<object>();

/** The sheet's plugins had no use for this Esc, although ProseMirror will prevent its default (captureKeyDown). */
export function passEscFromSheet(event: KeyboardEvent): void {
  unusedBySheet.add(event);
}

/** Marks an Esc as used, so that the same press does nothing more. */
export function takeEsc(event: KeyboardEvent): void {
  taken.add(event);
  event.preventDefault();
}

/** Whether an Esc is still free for a step of the page: nobody used it and no layer is open. */
export function escFree(event: Key): boolean {
  return layers.length === 0 && unused(event);
}

function unused(event: Key): boolean {
  return !taken.has(event) && (!event.defaultPrevented || unusedBySheet.has(event));
}

/** The key that closed a layer is still down: its repeats must not reach a dialog under that layer either. */
let held = false;

function shut(layer: Layer, event: KeyboardEvent): void {
  held = true;
  takeEsc(event);
  const before = document.activeElement;
  layer.close();
  // A layer that has already moved the focus itself knows better where it belongs.
  if (layer.returnTo === false || document.activeElement !== before) return;
  const target = layer.returnTo?.() ?? layer.openedBy;
  if (target instanceof HTMLElement && target.isConnected && target !== document.body && target !== before) target.focus({ preventScroll: true });
}

function onCapture(event: KeyboardEvent): void {
  if (event.key !== "Escape") return;
  if (!event.repeat) held = false;
  else if (held) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const foreground = layers.filter((layer) => !layer.background);
  const upper = foreground.at(-1);
  if (!upper) return;
  if (composing(event)) {
    event.stopImmediatePropagation();
    return;
  }
  const modals = openModals();
  if (modals.some((dialog) => !upper.modals.has(dialog))) {
    // The dialog's own `cancel` is the key's default action, so it still comes.
    if (foreground.some((layer) => layer.popover)) event.stopImmediatePropagation();
    return;
  }
  event.stopImmediatePropagation();
  if (event.repeat) event.preventDefault();
  else shut(upper, event);
}

function onBubble(event: KeyboardEvent): void {
  if (event.key !== "Escape" || event.repeat || composing(event) || !unused(event)) return;
  const modals = openModals();
  const upper = layers.filter((layer) => layer.background).at(-1);
  if (upper) {
    if (modals.every((dialog) => !upper.behindDialogs && upper.modals.has(dialog))) shut(upper, event);
    return;
  }
  if (modals.length === 0 && finals.some((step) => step(event))) takeEsc(event);
}

function install(): () => void {
  if (installed++ === 0) {
    window.addEventListener("keydown", onCapture, true);
    window.addEventListener("keydown", onBubble);
  }
  return () => {
    if (--installed > 0) return;
    window.removeEventListener("keydown", onCapture, true);
    window.removeEventListener("keydown", onBubble);
  };
}

function add<T>(list: T[], item: T): () => void {
  list.push(item);
  const uninstall = install();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    list.splice(list.indexOf(item), 1);
    uninstall();
  };
}

/** Puts a layer on top. The returned function takes it away; call it whenever the layer is gone, also after its own close. */
export function openEscLayer(close: () => void, options: EscLayerOptions = {}): () => void {
  return add(layers, { ...options, close, openedBy: document.activeElement, modals: new Set(openModals()) });
}

/** A step for an Esc that nothing on the page used; it returns whether it did something. */
export function addEscFinal(step: EscFinal): () => void {
  return add(finals, step);
}

/** Registers a layer while `open`; closing it in any way, unmounting included, takes it off the stack. */
export function useEscLayer(open: boolean, close: () => void, { background, behindDialogs, popover, returnTo }: EscLayerOptions = {}): void {
  const latest = useRef({ close, returnTo });
  useLayoutEffect(() => {
    latest.current = { close, returnTo };
  });
  // A layout effect: the layer's own content takes the focus in later effects, so the opener is still the active element.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const back = latest.current.returnTo;
    return openEscLayer(() => latest.current.close(), {
      background, behindDialogs, popover,
      returnTo: back === false ? false : () => { const now = latest.current.returnTo; return now ? now() : null; },
    });
  }, [open, background, behindDialogs, popover]);
}
