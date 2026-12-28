"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { returnTarget } from "../dialog-focus";
import { cssZoomOf } from "../side-shell/page-scale";
import { isOutside, placePopover, type AnchorRect } from "./popover-position";
import styles from "./Popover.module.css";

export type PopoverProps = {
  open: boolean;
  /** The element it sits beside; also where the focus returns on Escape. */
  anchor: RefObject<HTMLElement | null>;
  /** Positions at a caret or selection. The element remains the Escape focus target. */
  getAnchorRect?: () => AnchorRect;
  /** Names it for assistive technology. */
  label: string;
  children?: ReactNode;
  /** Escape or a click outside: the popover never closes itself. */
  onClose: () => void;
  /** false: shown in the page flow, not anchored (the catalogue and previews). */
  floating?: boolean;
};

/**
 * The shared popover (UI-6A): a small raised panel anchored to an element. It
 * is not modal, so the page stays live; Escape and a click outside call
 * `onClose`, and Escape gives the focus back to the anchor.
 */
export function Popover({ open, anchor, getAnchorRect, label, children, onClose, floating = true }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);

  // Placed after layout, from the measured size, before the browser paints.
  useLayoutEffect(() => {
    const el = ref.current;
    const target = anchor.current;
    if (!open || !floating || el === null || target === null) return;
    // Placed in viewport px, written in the popover's own px (the shell may be zoomed).
    const place = () => {
      const zoom = cssZoomOf(el);
      const at = placePopover(getAnchorRect?.() ?? target.getBoundingClientRect(),
        { width: el.offsetWidth * zoom, height: el.offsetHeight * zoom }, { width: innerWidth, height: innerHeight });
      setPosition({ x: at.x / zoom, y: at.y / zoom });
    };
    place();
    window.addEventListener("resize", place);
    // A scroll of the page or of any ancestor moves the anchor: the popover follows it (scroll does not bubble, so capture).
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, floating, anchor, getAnchorRect]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (isOutside(event.target as Node | null, ref.current, getAnchorRect ? null : anchor.current)) onClose();
    };
    // Escape is read on the document: opening does not move the focus in, so it may still be on the anchor.
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      returnTarget(anchor.current, (el) => el.isConnected)?.focus();
      onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, anchor, getAnchorRect, onClose]);

  if (!open) return null;
  const style = floating ? { left: position?.x ?? 0, insetBlockStart: position?.y ?? 0, visibility: position ? undefined : ("hidden" as const) } : undefined;
  return (
    <div ref={ref} data-window={floating ? "popover" : undefined} role="dialog" aria-label={label} className={floating ? styles.popover : `${styles.popover} ${styles.inline}`}
      style={style}>
      {children}
    </div>
  );
}
