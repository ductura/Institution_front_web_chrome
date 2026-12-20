"use client";

import { Dialog } from "@ductura/ui";
import { useEffect, useRef, type ComponentProps } from "react";
import styles from "./StudentConfirmation.module.css";

/** Keep native modal focus, Escape and return focus. Resize only this open confirmation. */
export function StudentConfirmation(props: ComponentProps<typeof Dialog>) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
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
  return <div ref={box} className={styles.confirm}><Dialog {...props} /></div>;
}
