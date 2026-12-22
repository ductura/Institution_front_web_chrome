/**
 * ED-45 (P2-17): a part of the editor that lives outside the panel layout (a
 * mark's popover in the text, the chapter sheet) asks the right panel to open
 * one of its groups, as the prototype's `data-act="tab"` does ("Poveži u
 * Literaturi" opens Literatura). The layout opens the group in every layout
 * (tab, context view, icon strip), opens the drawer on a narrow screen and
 * leaves focus mode, so the group is really in front of the person.
 */
import type { PanelGroup } from "./preferences";

export const OPEN_PANEL_EVENT = "ductura:open-panel";

const GROUPS: readonly PanelGroup[] = ["sources", "comments", "review", "work", "assistant"];

/** Asks the panel layout of this page to open `group`. */
export function requestPanel(group: PanelGroup, target: EventTarget = document): void {
  target.dispatchEvent(new CustomEvent(OPEN_PANEL_EVENT, { detail: group }));
}

const ASK_EVERY_MS = 100;
const ASK_TIMES = 30;

/**
 * Opens `group` and repeats `ask` until something in it answers (true). A panel is loaded only when it is first
 * opened, so a single later question can come before its content listens. It gives up after three seconds.
 */
export function askInPanel(group: PanelGroup, ask: () => boolean, target: EventTarget = document): void {
  if (ask()) return;
  requestPanel(group, target);
  let left = ASK_TIMES;
  const again = () => { if (!ask() && --left > 0) setTimeout(again, ASK_EVERY_MS); };
  setTimeout(again, ASK_EVERY_MS);
}

/** The group an event asks for; anything else (an old or foreign event) asks for nothing. */
export function requestedPanel(event: Event): PanelGroup | null {
  const detail = (event as CustomEvent<unknown>).detail;
  return GROUPS.find((group) => group === detail) ?? null;
}
