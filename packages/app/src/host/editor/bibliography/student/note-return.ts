/** Restrict navigation to the editor that produced this list. A delayed render
 * must never send the reader to a different citation with the same number. */
export function returnToNote(root: HTMLElement, number: number, total: number): boolean {
  const marks = root.querySelectorAll<HTMLElement>("span[data-citation], span[data-footnote]");
  const mark = marks[number - 1];
  if (!mark?.isConnected || marks.length !== total) return false;
  if (!mark.hasAttribute("tabindex")) {
    mark.tabIndex = -1;
    mark.addEventListener("blur", () => {
      if (mark.getAttribute("tabindex") === "-1") mark.removeAttribute("tabindex");
    }, { once: true });
  }
  mark.focus({ preventScroll: true });
  mark.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  return true;
}
