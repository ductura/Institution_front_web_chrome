// ED-PROTOTIP-USKLADI (lijevo): the "…" on a chapter row (prototype rail.js `rmore`) opens the chapter's
// "Više radnji" menu. The menu lives in the chapter sheet (ChapterPanel), which follows the heading under
// the cursor; the row first puts the cursor on its heading and then asks the sheet to open the menu.
// The chapter is read from the cursor, as for every other action; the only thing that travels is the
// "…" button the menu is anchored to (a Popover opens beside it and gives the focus back to it).

export const CHAPTER_MENU_EVENT = "ductura:open-chapter-menu";

type Sender = Pick<EventTarget, "dispatchEvent">;
type Listener = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Asks the chapter sheet to open its "Više radnji" menu for the chapter the cursor is in, beside `anchor`. */
export function requestChapterMenu(target?: Sender, anchor?: HTMLElement | null): void {
  (target ?? document).dispatchEvent(new CustomEvent(CHAPTER_MENU_EVENT, { detail: anchor ? { anchor } : null }));
}

/** Calls `handler` on each request (with the "…" button it came from, when it has one); returns the function that stops listening. */
export function onChapterMenuRequest(handler: (anchor: HTMLElement | null) => void, target?: Listener): () => void {
  const on = target ?? document;
  const listener = (event: Event) => handler((event as CustomEvent<{ anchor?: HTMLElement } | null>).detail?.anchor ?? null);
  on.addEventListener(CHAPTER_MENU_EVENT, listener);
  return () => on.removeEventListener(CHAPTER_MENU_EVENT, listener);
}

/** The "Započni rad u tri koraka" wizard is asked for with this event (the rail's empty structure and the "Nit rada" card). */
export const startWizardEvent = "ductura:open-start-wizard";
