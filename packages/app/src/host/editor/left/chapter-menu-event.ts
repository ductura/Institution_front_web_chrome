// ED-PROTOTIP-USKLADI (lijevo): the "…" on a chapter row (prototype rail.js `rmore`) opens the chapter's
// "Više radnji" menu. The menu lives in the chapter sheet (ChapterPanel), which follows the heading under
// the cursor; the row first puts the cursor on its heading and then asks the sheet to open the menu.
// No data travels: the sheet reads the chapter from the cursor, as it does for every other action.

export const CHAPTER_MENU_EVENT = "ductura:open-chapter-menu";

type Sender = Pick<EventTarget, "dispatchEvent">;
type Listener = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** Asks the chapter sheet to open its "Više radnji" menu for the chapter the cursor is in. */
export function requestChapterMenu(target?: Sender): void {
  (target ?? document).dispatchEvent(new Event(CHAPTER_MENU_EVENT));
}

/** Calls `handler` on each request; returns the function that stops listening. */
export function onChapterMenuRequest(handler: () => void, target?: Listener): () => void {
  const on = target ?? document;
  on.addEventListener(CHAPTER_MENU_EVENT, handler);
  return () => on.removeEventListener(CHAPTER_MENU_EVENT, handler);
}
