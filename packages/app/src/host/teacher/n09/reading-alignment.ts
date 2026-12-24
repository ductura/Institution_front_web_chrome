const blockIn = (sheet: HTMLElement, id: string) => sheet.querySelector<HTMLElement>('[data-node-id="' + CSS.escape(id) + '"]');

/** Puts the first block being read on one sheet, if the other has it too, at the same height on both. */
export function alignReading(other: HTMLElement, read: HTMLElement) {
  const box = read.getBoundingClientRect();
  for (const block of read.querySelectorAll<HTMLElement>("[data-node-id]")) {
    const rect = block.getBoundingClientRect();
    if (rect.bottom <= box.top + 1) continue;
    if (rect.top >= box.bottom) return;
    const twin = blockIn(other, block.dataset.nodeId!);
    if (!twin) continue;
    other.scrollTop += twin.getBoundingClientRect().top - other.getBoundingClientRect().top - (rect.top - box.top);
    return;
  }
}

/** Scrolls to a block and returns the height it ended up at, which near the end of a sheet is below the one asked for. */
export function scrollToBlock(sheet: HTMLElement, id: string, height = 8) {
  const block = blockIn(sheet, id);
  if (!block) return height;
  const at = () => block.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
  sheet.scrollTop += at() - height;
  return at();
}

/** Brings the first marked difference into view on both sheets. False when no text is marked, as with a changed picture. */
export function showFirstDifference(before: HTMLElement, after: HTMLElement) {
  const added = after.querySelector<HTMLElement>("[data-diff]");
  const removed = before.querySelector<HTMLElement>("[data-diff]");
  const removedFrom = removed?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
  const twin = removedFrom === undefined ? null : blockIn(after, removedFrom);
  const removedFirst = removed && (!added || (twin && !twin.contains(added) && twin.compareDocumentPosition(added) & Node.DOCUMENT_POSITION_FOLLOWING));
  const [mark, sheet, other] = removedFirst ? [removed, before, after] : [added, after, before];
  if (!mark) return false;
  sheet.scrollTop += mark.getBoundingClientRect().top - sheet.getBoundingClientRect().top - sheet.clientHeight * 0.35;
  alignReading(other, sheet);
  return true;
}
