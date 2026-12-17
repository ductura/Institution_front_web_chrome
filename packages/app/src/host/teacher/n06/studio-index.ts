// Rich objects have no comment offsets. Keep their captions separate from
// paragraph text and never transfer attachment identifiers, bytes or cells.
export function studioIndex(root: HTMLElement | null, headings: ReadonlySet<string>) {
  const items = [];
  let after = 0;
  let section = "";
  if (root) for (const element of root.querySelectorAll<HTMLElement>("[data-node-id],[data-studio-item]")) {
    const { nodeId, studioItem, kind, caption } = element.dataset;
    if (nodeId && element.textContent?.trim()) {
      if (headings.has(nodeId)) section = nodeId;
      else after++;
    } else if (studioItem && (kind === "figure" || kind === "table" || kind === "formula")) {
      items.push({ id: studioItem, kind, caption: caption ?? "", section, after });
    }
  }
  return items;
}
