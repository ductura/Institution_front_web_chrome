// A box and its paragraphs all have ids. Only read or search the text once.
export function isTextBlock(node: Element): boolean {
  return node.childElementCount === 0 || !node.querySelector("[data-node-id]");
}

export function textBlocks(root: HTMLElement | null): HTMLElement[] {
  return Array.from(root?.querySelectorAll<HTMLElement>("[data-node-id]") ?? []).filter(isTextBlock);
}

// The manuscript may extend behind fixed controls outside its scrolling pane.
export function visibleParagraph(root: HTMLElement | null, blocks: HTMLElement[]) {
  let visibleTop = 0;
  let bottom = window.innerHeight;
  for (let ancestor = root; ancestor; ancestor = ancestor.parentElement) {
    if (!/^(auto|scroll|hidden|clip)$/.test(getComputedStyle(ancestor).overflowY)) continue;
    const rect = ancestor.getBoundingClientRect();
    visibleTop = Math.max(visibleTop, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  return blocks.find(block => {
    const rect = block.getBoundingClientRect();
    return Math.min(rect.bottom, bottom) > Math.max(rect.top, visibleTop);
  });
}
