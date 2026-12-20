"use client";

import { Dialog } from "@ductura/ui";
import { useEffect, useRef, type PointerEvent, type ComponentProps } from "react";
import styles from "./StudentConfirmation.module.css";

/** Keep native modal focus, Escape and return focus. Resize only this open confirmation. */
export function StudentConfirmation(props: ComponentProps<typeof Dialog>) {
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const canDismiss = () => props.dismissible !== false && props.modal !== false
    && (window.visualViewport?.scale ?? 1) === 1
    && window.matchMedia?.("(max-width: 640px), (max-height: 480px) and (orientation: landscape)").matches;
  function start(event: PointerEvent<HTMLDivElement>) {
    gesture.current = null;
    // Leave the text, buttons and native scrolling alone. A second touch cancels the gesture.
    if (!event.isPrimary || event.pointerType !== "touch" || !(event.target instanceof HTMLHeadingElement)
      || event.target.closest("dialog")?.scrollTop !== 0 || !canDismiss()) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    const from = gesture.current;
    gesture.current = null;
    if (!from || event.pointerId !== from.id || !canDismiss()) return;
    const dy = event.clientY - from.y;
    if (dy >= 64 && dy > 2 * Math.abs(event.clientX - from.x)) props.onClose();
  }
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    gesture.current = null;
    const viewport = window.visualViewport;
    const host = box.current;
    if (!props.open || !viewport || !host) return;
    const sync = () => {
      // Let a person who has zoomed in pan without the sheet following every gesture.
      if (viewport.scale !== 1 || viewport.height <= 0) {
        host.style.removeProperty("--visible-height");
        host.style.removeProperty("--visible-bottom");
        return;
      }
      host.style.setProperty("--visible-height", viewport.height + "px");
      host.style.setProperty("--visible-bottom", viewport.offsetTop + viewport.height + "px");
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, [props.open]);

  if (!props.open) return null;
  return <div ref={box} className={styles.confirm} data-dismissible={props.dismissible !== false && props.modal !== false}
    onPointerDown={start} onPointerUp={finish} onPointerCancel={() => { gesture.current = null; }}>
    <Dialog {...props} />
  </div>;
}
