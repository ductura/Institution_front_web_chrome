"use client";

// The one place of the offers after a paste and of their answers ("Prepoznat izvor", "Zalijepljeno. Što je ovo?",
// "Spoji retke"). They used to be drawn after the whole shell, below the screen. In the order of the keyboard they
// come right after the tool row (Alt+F10); on the screen they float over the foot of the sheet and move no text.
import { cssZoomOf } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { useLocalEditor } from "@/components/editor/LocalDocument";

import { BelowBar } from "../../../../../../src/components/editor/layout-prefs/below-bar.tsx";
import styles from "./PasteOffers.module.css";

const GAP = 8;

/** The foot of the sheet while the line with the caret is above it. A line still lower is on its way there: the paste scrolls it into view. */
export function offersAt(offers: { top: number }, caret: { bottom: number }): "top" | "foot" {
  return caret.bottom + GAP > offers.top ? "top" : "foot";
}

export function PasteOffers({ children }: { children: ReactNode }) {
  const editor = useLocalEditor();
  // State, not a ref: the row under the tools comes a render later and the element is then a new one.
  const [element, setElement] = useState<HTMLDivElement | null>(null);

  // The place is chosen when an offer opens or changes its size, and not on a scroll: it never runs from the pointer.
  useEffect(() => {
    if (!editor || !element || typeof ResizeObserver === "undefined") return undefined;
    const choose = () => {
      delete element.dataset.at;
      if (!element.firstElementChild || editor.isDestroyed) return;
      const row = element.parentElement!.getBoundingClientRect();
      element.style.setProperty("--paste-offers-top", `${(row.bottom + GAP) / cssZoomOf(element)}px`);
      if (offersAt(element.getBoundingClientRect(), editor.view.coordsAtPos(editor.state.selection.head)) === "top") element.dataset.at = "top";
    };
    const watch = new ResizeObserver(choose);
    watch.observe(element);
    return () => watch.disconnect();
  }, [editor, element]);

  return <BelowBar><div ref={setElement} className={styles.place} data-paste-offers="">{children}</div></BelowBar>;
}
