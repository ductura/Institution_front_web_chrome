"use client";

import { useEffect, useState } from "react";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import styles from "../SidePanels.module.css";
import { PANEL_ICONS } from "./panel-icons";
import type { PanelGroup } from "./preferences";

export type DockPart = "contents" | "sources" | "write" | "mentor" | "check";

/** STUD-1: which panel group each dock button opens; "Sadržaj" is the structure drawer, "Piši" the sheet. */
export const DOCK_GROUPS: Readonly<Partial<Record<DockPart, PanelGroup>>> = { sources: "sources", mentor: "comments", check: "review" };

const marks: Record<DockPart, string> = {
  contents: "M4 6h2M9 6h11M4 12h2M9 12h11M4 18h2M9 18h11",
  sources: PANEL_ICONS.sources,
  write: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  mentor: PANEL_ICONS.comments,
  check: PANEL_ICONS.review,
};

/** The dock gives way to the quick tools above the keyboard while the text has the focus (package mobile.css `typing`). */
function useWritingInText(): boolean {
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    const inText = (node: EventTarget | null) => node instanceof Element && node.closest('main [contenteditable="true"]') !== null;
    // Mounted while the text already has the focus (the window narrowed, or focus mode closed): no focusin follows.
    setWriting(inText(document.activeElement));
    const onIn = (event: FocusEvent) => setWriting(inText(event.target));
    const onOut = (event: FocusEvent) => { if (!inText(event.relatedTarget)) setWriting(false); };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  return writing;
}

/**
 * The phone's bottom dock (STUD-1, student package workspace.js `dock()`): Sadržaj, Izvori, Piši, Mentor, Provjera.
 * Each button opens what the header's two side buttons and the panel's tabs open; nothing is reachable only here.
 * A group switched off in "Prilagodi desni panel" has no button.
 * `inSheet`: the same dock at the foot of the open bottom sheet (Daniel 13. 12.: it stays in sight, as in the package,
 * whose sheet ends above the dock). The modal sheet makes the page's dock inert, so the sheet carries its own.
 */
export function StudentDock({ active, shown, onPick, inSheet = false }: {
  /** The open part; null while the sheet shows a group without a dock button (Komentari, Asistent). */
  active: DockPart | null;
  shown: readonly PanelGroup[];
  onPick: (part: DockPart) => void;
  inSheet?: boolean;
}) {
  const writing = useWritingInText();
  if (writing) return null;
  const parts = (Object.keys(marks) as DockPart[]).filter((part) => {
    const group = DOCK_GROUPS[part];
    return group === undefined || shown.includes(group);
  });
  return <nav className={inSheet ? `${styles.dock} ${styles.sheetDock}` : styles.dock} aria-label={t.dock.label}
    data-student-dock={inSheet ? "sheet" : ""}>
    {parts.map((part) => <button key={part} type="button" aria-current={part === active ? "true" : undefined}
      data-dock={part} onClick={() => onPick(part)}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={marks[part]} /></svg>
      <span>{t.dock[part]}</span>
    </button>)}
  </nav>;
}
