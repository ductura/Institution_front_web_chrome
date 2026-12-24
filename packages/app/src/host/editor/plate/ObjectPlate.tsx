"use client";
// ED-TRAKA-TABLICE (Daniel, 24 Dec 2026): the small plate of tools for one object in the sheet (a table; pictures and
// boxes are to use it too). It floats over the middle of the object's upper edge and takes no place in the page, so the
// sheet never moves. It is always in the document for the keyboard and a screen reader; it shows while the mouse is
// near the object or the plate, and without a mouse while the focus is in the object. Typing hides it.
import { cssZoomOf } from "@ductura/ui";
import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

import styles from "./ObjectPlate.module.css";
import { isNear, plateMoveTarget, platePlace } from "./plate-place";

const SHOW_MS = 90, HIDE_MS = 420, PINNED_MS = 200;

type Props = {
  /** The editable text that holds the objects. */
  root: HTMLElement;
  /** What an object is, as a selector inside `root`. */
  selector: string;
  /** The object the plate acts on now; null draws nothing. */
  object: HTMLElement | null;
  /** The mouse came to an object, or left the last one (null). */
  onNear: (object: HTMLElement | null) => void;
  /** Stays open whatever the mouse does (a choice under way, an error to read). */
  hold?: boolean;
  /** Esc in the plate: gives the focus back to the object. */
  onLeave: () => void;
  children: ReactNode;
} & Pick<HTMLAttributes<HTMLDivElement>, "id">; // and the owner's data attributes

export function ObjectPlate({ root, selector, object, onNear, hold = false, onLeave, children, ...rest }: Props) {
  const plate = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const now = useRef({ object, onNear, hold });
  useLayoutEffect(() => { now.current = { object, onNear, hold }; });

  useEffect(() => {
    const page = root.ownerDocument, view = page.defaultView ?? window;
    let timer: number | undefined, frame = 0, mouse = true, near = false, coming: HTMLElement | null = null;
    const inPlate = (node: EventTarget | null) => node instanceof Node && !!plate.current?.contains(node);
    const objectOf = (node: EventTarget | null) => {
      const found = node instanceof Element ? node.closest<HTMLElement>(selector) : null;
      return found && root.contains(found) ? found : null;
    };
    /** The focus is in an object, or an object is chosen as a whole. */
    const atObject = () => objectOf(page.activeElement) !== null
      || (page.activeElement === root && !!now.current.object?.classList.contains("ProseMirror-selectednode"));
    const held = () => now.current.hold || inPlate(page.activeElement) || !!plate.current?.querySelector('[aria-expanded="true"]')
      || (!mouse && atObject());
    const show = (at: HTMLElement | null) => { view.clearTimeout(timer); coming = null; if (at) now.current.onNear(at); setShown(true); };
    const later = () => {
      view.clearTimeout(timer);
      coming = null;
      timer = view.setTimeout(() => {
        if (held()) { later(); return; }
        setShown(false);
        now.current.onNear(null);
      }, HIDE_MS);
    };
    const point = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      mouse = true;
      const { target, clientX: x, clientY: y } = event;
      view.cancelAnimationFrame(frame);
      frame = view.requestAnimationFrame(() => {
        const stage = root.closest("[data-work-scroll]") ?? root;
        const current = now.current.object;
        const open = plate.current?.dataset["shown"] === "true";
        let found: HTMLElement | null = null;
        if (inPlate(target)) found = current;
        else if (target instanceof Node && stage.contains(target)) {
          if (current?.isConnected && isNear({ x, y }, current.getBoundingClientRect(), plate.current?.getBoundingClientRect() ?? null)) found = current;
          else found = [...root.querySelectorAll<HTMLElement>(selector)].find((one) => isNear({ x, y }, one.getBoundingClientRect(), null)) ?? null;
        }
        if (found && open && found === current) { view.clearTimeout(timer); coming = null; near = true; }
        else if (found) {
          if (coming === found) return;
          // A mouse that only crosses the edge opens nothing.
          const at = found;
          view.clearTimeout(timer);
          coming = at;
          timer = view.setTimeout(() => { near = true; show(at); }, SHOW_MS);
        } else if (near) { near = false; later(); }
        else if (coming) { view.clearTimeout(timer); coming = null; }
      });
    };
    const gone = () => { view.cancelAnimationFrame(frame); if (near) { near = false; later(); } };
    const down = (event: PointerEvent) => {
      mouse = event.pointerType !== "touch";
      // Cells drawn into a choice under a pressed mouse go on under the plate.
      if (!inPlate(event.target)) plate.current?.setAttribute("data-through", "");
      if (!mouse && objectOf(event.target)) show(null);
    };
    const up = () => plate.current?.removeAttribute("data-through");
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Tab" || event.key.startsWith("Arrow")) mouse = false;
      // The way from the object to its tools; a second press in the plate goes on to the main bar.
      if (event.key !== "F10" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !atObject()) return;
      const first = plate.current?.querySelector<HTMLElement>("button:not(:disabled)");
      if (!first) return;
      event.preventDefault();
      first.focus({ preventScroll: true });
    };
    const focus = (event: FocusEvent) => {
      if (inPlate(event.target) || (!mouse && objectOf(event.target))) show(null);
      else if (!near) later();
    };
    const typed = () => { if (now.current.hold) return; view.clearTimeout(timer); coming = null; near = false; setShown(false); };
    page.addEventListener("pointermove", point);
    page.documentElement.addEventListener("pointerleave", gone);
    page.addEventListener("pointerdown", down, true);
    page.addEventListener("pointerup", up, true);
    page.addEventListener("pointercancel", up, true);
    view.addEventListener("keydown", key, true);
    page.addEventListener("focusin", focus);
    root.addEventListener("beforeinput", typed);
    return () => {
      view.clearTimeout(timer);
      view.cancelAnimationFrame(frame);
      page.removeEventListener("pointermove", point);
      page.documentElement.removeEventListener("pointerleave", gone);
      page.removeEventListener("pointerdown", down, true);
      page.removeEventListener("pointerup", up, true);
      page.removeEventListener("pointercancel", up, true);
      view.removeEventListener("keydown", key, true);
      page.removeEventListener("focusin", focus);
      root.removeEventListener("beforeinput", typed);
    };
  }, [root, selector]);

  // Where it stands: written straight to the element, so that it keeps up with a scroll.
  useLayoutEffect(() => {
    const own = plate.current;
    if (!own || !object) return undefined;
    const view = own.ownerDocument.defaultView ?? window;
    const stage = object.closest("[data-work-scroll]");
    const place = () => {
      const size = own.getBoundingClientRect();
      const written = object.querySelector("[data-range-cell]") ?? (object.contains(own.ownerDocument.activeElement) ? own.ownerDocument.activeElement : null);
      const at = platePlace(object.getBoundingClientRect(), size, stage?.getBoundingClientRect() ?? { left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight }, written?.getBoundingClientRect() ?? null);
      const zoom = cssZoomOf(own);
      own.toggleAttribute("data-out", at === null);
      if (at) own.style.translate = `${Math.round(at.x) / zoom}px ${Math.round(at.y) / zoom}px`;
    };
    place();
    view.addEventListener("scroll", place, true);
    view.addEventListener("resize", place);
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    sizes?.observe(own);
    sizes?.observe(root);
    // The sheet settles for a moment after the window or the text changes.
    const settled = view.setTimeout(place, PINNED_MS);
    return () => {
      view.clearTimeout(settled);
      sizes?.disconnect();
      view.removeEventListener("scroll", place, true);
      view.removeEventListener("resize", place);
    };
  });

  if (!object) return null;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // A menu opened from the plate is drawn elsewhere, and its keys are its own.
    if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onLeave(); return; }
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    const next = plateMoveTarget(all.indexOf(event.target), all.length, event.key);
    if (next === null) return;
    event.preventDefault();
    all[next]!.focus({ preventScroll: true });
  };
  return createPortal(
    <div {...rest} ref={plate} className={styles.plate} data-object-plate="" data-shown={shown || hold} onKeyDown={onKeyDown}>{children}</div>,
    root.ownerDocument.body,
  );
}
