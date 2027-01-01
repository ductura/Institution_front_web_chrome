// R-150: from the paragraph's footnote to its words at the foot of the sheet.
const shown = (elements: Iterable<HTMLElement>) => [...elements].find(element => element.closest("[hidden]") === null);

/** Focuses the n-th footnote (from 0) of a block on the sheet; false when the sheet does not show it. */
export function findFootnote(id: string, n: number, root: ParentNode = document): HTMLElement | null {
  const block = shown([...root.querySelectorAll<HTMLElement>("[data-node-id]")]
    .filter(element => element.dataset.nodeId === id && element.querySelector('[data-atom="footnote"]') !== null));
  const mark = block?.querySelectorAll<HTMLElement>('[data-atom="footnote"]')[n];
  if (!mark) return null;
  const words = [...(mark.closest('[role="document"]') ?? root)
    .querySelectorAll<HTMLElement>("[data-sheet-footnotes] p")];
  return words.find(line => line.querySelector("sup")?.textContent === mark.textContent) ?? mark;
}

export function openFootnote(target: HTMLElement) {
  target.tabIndex = -1;
  target.focus();
  target.scrollIntoView?.({ block: "center" });
}
