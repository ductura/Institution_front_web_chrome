"use client";

import { useRef, type MouseEvent } from "react";

import { isBackdropClick } from "./drawer/drawer-click";

const beside = (event: MouseEvent<HTMLElement>) => event.target === event.currentTarget
  && isBackdropClick(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());

/**
 * Whether a click on a modal dialog may close it: only when the press also began beside the dialog. A text selection
 * begun in a field and let go outside clicks the backdrop too, and must not close the dialog over what was typed.
 */
export function useBackdropPress() {
  const inside = useRef(false);
  return {
    onPointerDown: (event: MouseEvent<HTMLElement>) => { inside.current = !beside(event); },
    closes: (event: MouseEvent<HTMLElement>) => !inside.current && beside(event),
  };
}
