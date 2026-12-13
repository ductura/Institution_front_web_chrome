"use client";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import styles from "../SidePanels.module.css";
import { PANEL_ICONS } from "./panel-icons";
import type { PanelGroup } from "./preferences";

export type DockPart = "contents" | "sources" | "write" | "mentor" | "check";

/** STUD-1: which panel group each dock button opens; "Sadržaj" is the structure drawer, "Piši" the sheet. */
export const DOCK_GROUPS: Readonly<Partial<Record<DockPart, PanelGroup>>> = { sources: "sources", mentor: "work", check: "review" };

const marks: Record<DockPart, string> = {
  contents: "M4 6h2M9 6h11M7 12h2M12 12h8M7 18h2M12 18h8",
  sources: PANEL_ICONS.sources,
  write: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  // The package's dock: Mentor is two speech bubbles, Provjera a list with ticks (our own drawing, our stroke).
  mentor: "M3 4.5h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H8l-3.5 3v-3H3a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM18.5 9H20a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1.5v3L15 17h-4.5",
  check: "M4 6l1.5 1.5L8 5M11 6h9M4 12l1.5 1.5L8 11M11 12h9M4 18l1.5 1.5L8 17M11 18h9",
};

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
