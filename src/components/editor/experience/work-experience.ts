/** The sample and every text work share navigation; storage stays with each host. */
export const WORK_EXPERIENCE_BREAKPOINTS = { rail: 1090, panel: 920, grid: 760, phone: 760 } as const;

export const WORK_EXPERIENCE_MODES = [
  { id: "write", label: "Pisanje", icon: "pen", sampleIcon: "PenLine" },
  { id: "read", label: "Čitanje", icon: "book", sampleIcon: "BookOpen" },
  { id: "check", label: "Provjera", icon: "check", sampleIcon: "ListChecks" },
] as const;

export const WORK_EXPERIENCE_PANELS = [
  { id: "comments", sampleId: "mentor", label: "Mentor", sampleIcon: "MessagesSquare" },
  { id: "sources", sampleId: "sources", label: "Izvori", sampleIcon: "BookOpen" },
  { id: "review", sampleId: "check", label: "Pregled", sampleIcon: "ListChecks" },
  { id: "work", sampleId: "work", label: "Rad", sampleIcon: "FileText" },
  { id: "assistant", sampleId: "assist", label: "Pomoćnik", sampleIcon: "Lightbulb" },
] as const;

/** The top bar's Mentor button opens the comments of a draft; on a submitted work it is off. */
export const mentorActionHr = { button: "Mentor", comments: "Komentari mentora", submitted: "Prikaz mentora" } as const;

export type WorkMode = (typeof WORK_EXPERIENCE_MODES)[number]["id"];
export type WorkPanel = (typeof WORK_EXPERIENCE_PANELS)[number]["id"];

export const WORK_PANEL_ORDER: readonly WorkPanel[] = WORK_EXPERIENCE_PANELS.map(({ id }) => id);

/** Review is a visible panel; opening it must never leave the writing tab selected. */
export function activeWorkMode(reading: boolean, reviewing: boolean): WorkMode {
  return reading ? "read" : reviewing ? "check" : "write";
}

/** Returning to writing respects hidden groups and cannot select Review again. */
export function writingPanel(shown: readonly WorkPanel[]): WorkPanel | null {
  return shown.includes("comments") ? "comments" : shown.find((panel) => panel !== "review") ?? null;
}

/** A direct request can reveal a hidden panel without changing saved preferences. */
export function availableWorkPanels(shown: readonly WorkPanel[], requested: WorkPanel | null, open: boolean): readonly WorkPanel[] {
  return open && requested !== null && !shown.includes(requested) ? [...shown, requested] : shown;
}

export const WORK_EXPERIENCE = {
  breakpoints: WORK_EXPERIENCE_BREAKPOINTS,
  modes: WORK_EXPERIENCE_MODES,
  panels: WORK_EXPERIENCE_PANELS,
  activeMode: activeWorkMode,
  writingPanel,
  availablePanels: availableWorkPanels,
} as const;
