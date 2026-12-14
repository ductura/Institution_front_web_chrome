"use client";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import styles from "../SidePanels.module.css";
import type { PanelGroup } from "./preferences";

export type DockPart = "contents" | "sources" | "write" | "mentor" | "check";

/** STUD-1: which panel group each dock button opens; "Sadržaj" is the structure drawer, "Piši" the sheet. */
export const DOCK_GROUPS: Readonly<Partial<Record<DockPart, PanelGroup>>> = { sources: "sources", mentor: "comments", check: "review" };

// Lucide paths from the student prototype. See packages/app/public/ogledni-rad/vendor/lucide-LICENSE.txt.
const marks: Record<DockPart, string> = {
  contents: "M8 5h13M13 12h8M13 19h8M3 10a2 2 0 0 0 2 2h3M3 5v12a2 2 0 0 0 2 2h3",
  sources: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  write: "M13 21h8M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
  mentor: "M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2zM20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1",
  check: "M13 5h8M13 12h8M13 19h8M3 17l2 2 4-4M3 7l2 2 4-4",
};

/**
 * The phone's bottom dock (STUD-1, student package workspace.js `dock()`): Sadržaj, Izvori, Piši, Mentor, Provjera.
 * Each button opens what the header's two side buttons and the panel's tabs open; nothing is reachable only here.
 * A group switched off in "Prilagodi desni panel" has no button.
 * `inSheet`: the same dock at the foot of the open bottom sheet (Daniel 13. 12.: it stays in sight, as in the package,
 * whose sheet ends above the dock). The modal sheet makes the page's dock inert, so the sheet carries its own.
 */
export function StudentDock({ active, shown, onPick, inSheet = false, readOnly = false }: {
  /** The open part; null while the sheet shows a group without a dock button (Komentari, Asistent). */
  active: DockPart | null;
  shown: readonly PanelGroup[];
  onPick: (part: DockPart) => void;
  inSheet?: boolean;
  readOnly?: boolean;
}) {
  const parts = (Object.keys(marks) as DockPart[]).filter((part) => {
    const group = DOCK_GROUPS[part];
    return group === undefined || shown.includes(group);
  });
  return <nav className={inSheet ? `${styles.dock} ${styles.sheetDock}` : styles.dock} aria-label={t.dock.label}
    data-student-dock={inSheet ? "sheet" : ""}>
    {parts.map((part) => <button key={part} type="button" aria-current={part === active ? "true" : undefined}
      data-dock={part} onClick={() => onPick(part)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={readOnly && part === "write" ? marks.sources : marks[part]} /></svg>
      <span>{readOnly && part === "write" ? "Čitaj" : t.dock[part]}</span>
    </button>)}
  </nav>;
}
