import type { StudioBlock } from "./studio-package";

export const isStudioFile = (name: string) => /\.(ductura|dkopija)$/i.test(name.trim());

/** Keep the package's order and the actual reader objects needed to rebuild a smaller archive. */
export function selectedBlocks(blocks: StudioBlock[], ids: ReadonlySet<string>) {
  return blocks.filter((block) => ids.has(block.id));
}

export function previewText(block: StudioBlock): string {
  const data = block.data as { paragraphs?: { text: string }[]; files?: { name: string; body: string }[] };
  if (block.kind === "text") return data.paragraphs?.map((row) => row.text).join("\n\n") ?? "";
  if (block.kind === "code") return data.files?.map((file) => file.name + "\n" + file.body).join("\n\n") ?? "";
  return "";
}

export function acceptedSelection(requested: StudioBlock[], acceptedIds: string[], skippedIds: string[], history: boolean) {
  const accepted = new Set(acceptedIds);
  const all = new Set([...acceptedIds, ...skippedIds]);
  if (all.size !== requested.length || all.size !== acceptedIds.length + skippedIds.length ||
    requested.some((block) => !all.has(block.id))) return null;
  return selectedBlocks(requested, accepted).map((block) => history ? block : { ...block, history: null });
}
