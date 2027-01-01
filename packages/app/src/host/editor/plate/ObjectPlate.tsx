"use client";
// ED-TRAKA-TABLICE (Daniel, 24 Dec 2026): the small plate of tools for one object in the sheet (a table; pictures and
// boxes are to use it too). It never lies over the text: it stands upright in the left margin beside the object, or
// beside the sheet. Without that room (a phone, a zoomed page) it lies at the foot of the stage, which gives it the
// place. It is always in the document for the keyboard and a screen reader; it shows while the mouse is near the object
// or the plate, and while the focus is in the object (at the foot only then). An object that is being worked in keeps the
// plate: the mouse over another one takes it only once nothing holds it.
import { cssZoomOf } from "@ductura/ui";
import { useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";

import styles from "./ObjectPlate.module.css";
import { isNear, plateColumn, plateMoveTarget, plateTop, saysRoom } from "./plate-place";

const SHOW_MS = 90, HIDE_MS = 420, SETTLED_MS = 200;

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

/** The focus is in the plate, or one of its menus is open. */
const inUse = (plate: HTMLElement | null) => !!plate && (plate.contains(plate.ownerDocument.activeElement) || plate.querySelector('[aria-expanded="true"]') !== null);

/** The object with the focus in it, or the one chosen as a whole. */
function focusedObject(root: HTMLElement, selector: string): HTMLElement | null {
  const active = root.ownerDocument.activeElement;
  if (active === root) return [...root.querySelectorAll<HTMLElement>(selector)].find((one) => one.classList.contains("ProseMirror-selectednode")) ?? null;
  return active && root.contains(active) ? active.closest<HTMLElement>(selector) : null;
}

/** Where the part of the page above the keyboard of a phone ends; a zoomed page has no such end. */
const keyboardTop = (view: Window) => view.visualViewport && view.visualViewport.scale < 1.1 ? view.visualViewport.offsetTop + view.visualViewport.height : Infinity;

export function ObjectPlate({ root, selector, object, onNear, hold = false, onLeave, children, ...rest }: Props) {
  const plate = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const now = useRef({ object, onNear, hold });
  useLayoutEffect(() => { now.current = { object, onNear, hold }; });

  useEffect(() => {
    const page = root.ownerDocument, view = page.defaultView ?? window;
    let timer: number | undefined, frame = 0, near = false, coming: HTMLElement | null = null;
    const focused = () => focusedObject(root, selector);
    const busy = () => now.current.hold || inUse(plate.current) || focused() !== null;
    const stop = () => { view.clearTimeout(timer); coming = null; };
    const later = () => {
      stop();
      timer = view.setTimeout(() => {
        if (now.current.hold || inUse(plate.current)) { later(); return; }
        // The mouse is gone; the plate goes back to the object with the focus, if there is one.
        now.current.onNear(null);
        setShown(focused() !== null);
      }, HIDE_MS);
    };
    const point = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const { target, clientX: x, clientY: y } = event;
      view.cancelAnimationFrame(frame);
      frame = view.requestAnimationFrame(() => {
        const stage = root.closest("[data-work-scroll]") ?? root;
        const current = now.current.object, own = plate.current;
        const open = own?.dataset["shown"] === "true";
        let found: HTMLElement | null = null;
        if (target instanceof Node && own?.contains(target)) found = current;
        else if (target instanceof Node && stage.contains(target)) {
          if (current?.isConnected && isNear({ x, y }, current.getBoundingClientRect(), open && own.dataset["place"] === "side" ? own.getBoundingClientRect() : null)) found = current;
          else found = [...root.querySelectorAll<HTMLElement>(selector)].find((one) => isNear({ x, y }, one.getBoundingClientRect(), null)) ?? null;
        }
        if (found !== current && busy()) found = null;
        if (found && open && found === current) { stop(); near = true; }
        else if (found) {
          if (coming === found) return;
          // A mouse that only crosses the edge opens nothing.
          const at = found;
          stop();
          coming = at;
          timer = view.setTimeout(() => { coming = null; if (at !== now.current.object && busy()) return; near = true; now.current.onNear(at); setShown(true); }, SHOW_MS);
        } else if (near) { near = false; later(); }
        else if (coming) stop();
      });
    };
    const gone = () => { view.cancelAnimationFrame(frame); if (near) { near = false; later(); } };
    const key = (event: globalThis.KeyboardEvent) => {
      // The way from the object to its tools; a second press in the plate goes on to the main bar.
      if (event.key !== "F10" || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const object = focused();
      if (!object) return;
      if (object !== now.current.object) flushSync(() => now.current.onNear(null));
      if (plate.current?.hasAttribute("data-out")) (page.activeElement === root ? object : page.activeElement!).scrollIntoView({ block: "center", behavior: "instant" });
      const first = plate.current?.querySelector<HTMLElement>("button:not(:disabled)");
      if (!first) return;
      event.preventDefault();
      first.focus({ preventScroll: true });
    };
    const focus = () => {
      const object = focused();
      // The mouse may still lie over another object: the one with the focus takes the plate from it.
      if (object && object !== now.current.object) { near = false; now.current.onNear(null); }
      if (object || inUse(plate.current)) { if (!near) stop(); setShown(true); }
      else if (!near) later();
    };
    const blur = () => { if (!near) later(); };
    page.addEventListener("pointermove", point);
    page.documentElement.addEventListener("pointerleave", gone);
    view.addEventListener("keydown", key, true);
    page.addEventListener("focusout", blur);
    page.addEventListener("focusin", focus);
    return () => {
      view.clearTimeout(timer);
      view.cancelAnimationFrame(frame);
      page.removeEventListener("pointermove", point);
      page.documentElement.removeEventListener("pointerleave", gone);
      view.removeEventListener("keydown", key, true);
      page.removeEventListener("focusout", blur);
      page.removeEventListener("focusin", focus);
    };
  }, [root, selector]);

  // Where it stands: written straight to the element, so that it keeps up with a scroll.
  const seen = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const own = plate.current;
    const stage = root.closest<HTMLElement>("[data-work-scroll]");
    if (!own || !object) return undefined;
    const page = own.ownerDocument, view = page.defaultView ?? window;
    const place = () => {
      const room = stage?.getBoundingClientRect() ?? { top: 0, left: 0, right: view.innerWidth, bottom: view.innerHeight };
      const box = object.getBoundingClientRect(), zoom = cssZoomOf(own);
      own.dataset["place"] = "side";
      const size = own.getBoundingClientRect();
      const x = plateColumn(Math.min(root.getBoundingClientRect().left, box.left), (root.closest("article") ?? root).getBoundingClientRect().left, room, size.width);
      let at: { x: number; y: number } | null = null;
      if (x !== null) {
        const y = plateTop((object.querySelector("tr") ?? object).getBoundingClientRect().top, box, size.height, room);
        at = y === null ? null : { x, y };
        if (stage) stage.style.marginBlockEnd = "";
      } else {
        own.dataset["place"] = "foot";
        const open = own.dataset["shown"] === "true" && (now.current.hold || inUse(own) || focusedObject(root, selector) !== null);
        const height = own.getBoundingClientRect().height;
        // The stage gives up its foot, so that the text ends above the plate and stays where it is; and also what the
        // keyboard of a phone covers.
        const covered = Math.max(0, room.bottom + (Number.parseFloat(stage?.style.marginBlockEnd ?? "") || 0) - keyboardTop(view));
        if (stage) stage.style.marginBlockEnd = open ? `${Math.ceil(height + 8 + covered)}px` : "";
        const foot = stage?.getBoundingClientRect() ?? room;
        at = open ? { x: (foot.left + foot.right - own.getBoundingClientRect().width) / 2, y: stage ? foot.bottom + 4 : foot.bottom - covered - height - 4 } : null;
        const cell = page.activeElement && object.contains(page.activeElement) ? page.activeElement : null;
        if (open && stage && cell && cell !== seen.current) {
          const line = cell.getBoundingClientRect(), over = line.bottom + 8 - foot.bottom;
          if (over > 0) stage.scrollBy({ top: Math.min(over, line.top - foot.top - 8), behavior: "instant" });
        }
        seen.current = open ? cell ?? seen.current : null;
      }
      own.toggleAttribute("data-out", at === null);
      own.querySelector('[role="toolbar"]')?.setAttribute("aria-orientation", own.dataset["place"] === "side" ? "vertical" : "horizontal");
      if (at) own.style.translate = `${Math.round(at.x) / zoom}px ${Math.round(at.y) / zoom}px`;
      // What the upright plate says stands before it; without the room there it narrows, or goes after the plate.
      for (const says of own.querySelectorAll<HTMLElement>(":scope > [data-says]")) {
        says.style.maxInlineSize = "";
        says.removeAttribute("data-after");
        if (!at || own.dataset["place"] !== "side") continue;
        const fits = saysRoom(at.x, says.getBoundingClientRect().width / zoom, zoom);
        if (fits === "after") says.setAttribute("data-after", "");
        else if (fits !== null) says.style.maxInlineSize = `${fits}px`;
      }
    };
    // The keyboard of a phone opens after the tap: the cell must stay in sight then too.
    const resized = () => { seen.current = null; place(); };
    let frame = 0;
    const focus = () => { view.cancelAnimationFrame(frame); frame = view.requestAnimationFrame(place); };
    place();
    view.addEventListener("scroll", place, true);
    view.addEventListener("resize", resized);
    view.visualViewport?.addEventListener("resize", resized);
    view.visualViewport?.addEventListener("scroll", place);
    page.addEventListener("focusin", focus);
    page.addEventListener("focusout", focus);
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    sizes?.observe(root);
    if (stage) sizes?.observe(stage);
    // The sheet settles for a moment after the window or the text changes.
    const settled = view.setTimeout(place, SETTLED_MS);
    return () => {
      view.clearTimeout(settled);
      view.cancelAnimationFrame(frame);
      sizes?.disconnect();
      view.removeEventListener("scroll", place, true);
      view.removeEventListener("resize", resized);
      view.visualViewport?.removeEventListener("resize", resized);
      view.visualViewport?.removeEventListener("scroll", place);
      page.removeEventListener("focusin", focus);
      page.removeEventListener("focusout", focus);
    };
  });
  const standing = object !== null;
  useEffect(() => {
    const stage = root.closest<HTMLElement>("[data-work-scroll]");
    return () => { if (stage) stage.style.marginBlockEnd = ""; };
  }, [root, standing]);

  if (!object) return null;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // A menu opened from the plate is drawn elsewhere, and its keys are its own.
    if (!(event.target instanceof HTMLElement) || !event.currentTarget.contains(event.target)) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onLeave(); return; }
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    const next = plateMoveTarget(all.indexOf(event.target), all.length, event.key, event.currentTarget.dataset["place"] === "side");
    if (next === null) return;
    event.preventDefault();
    all[next]!.focus({ preventScroll: true });
  };
  return createPortal(
    <div {...rest} ref={plate} className={styles.plate} data-object-plate="" data-shown={shown || hold} onKeyDown={onKeyDown}>{children}</div>,
    root.ownerDocument.body,
  );
}
