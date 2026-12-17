import type { PanelGroup } from "./preferences";

/** The marks of the right panel's groups: its tabs and (STUD-1) the phone's bottom dock draw the same ones. */
/** The package's Mentor mark, two speech bubbles: the phone's bottom dock and the bottom sheet's tab draw it. */
export const MENTOR_MARK = "M3 4.5h11a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1H8l-3.5 3v-3H3a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1zM18.5 9H20a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1.5v3L15 17h-4.5";
export const PANEL_ICONS: Readonly<Record<PanelGroup, string>> = {
  sources: "M5 4h9a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9",
  comments: "M4 5h16v11H10l-4 4v-4H4z",
  review: "M5 6h14M5 12h14M5 18h9",
  work: "M4 12l16-7-6 16-3-6z",
  assistant: "M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8zM18.5 15.5v3M17 17h3",
};
