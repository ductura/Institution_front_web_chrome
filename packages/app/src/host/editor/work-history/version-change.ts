// The student's comparison of one saved version with the text now in the editor: both as blocks of the editor's sheet, read as one
// work with what came and what went (merge-versions.ts). The server is only asked for the old text.
import { replayRichBlock } from "@/components/replay/replay-view";

import { mergeVersions, type MergedVersions } from "../../shared/work-paper/merge-versions";
import type { WorkBlocks } from "../../shared/work-paper/saved-work";

export type VersionChange = {
  readonly work: MergedVersions;
  readonly sources: readonly unknown[];
  /** How many blocks have something added, and how many something removed; one that changed counts on each side it changed. */
  readonly added: number;
  readonly removed: number;
  /** Blocks whose change is not in their words: another table, image, formula, or another kind of block. */
  readonly changed: number;
  /** Some of what came or went is not a paragraph but a table, an image, a formula or a page break. */
  readonly other: boolean;
  /** The blocks that stayed as they were, for "Samo promijenjeno". */
  readonly unchanged: ReadonlySet<string>;
  /** Nothing is marked but the works are not the same: the order or the look of the text, which the sheet does not mark. */
  readonly onlyShape: boolean;
};

/** The whole content of the blocks; the richer copy counts only when both works have one (older documents have none). */
function contentOf({ nodes }: WorkBlocks, rich: boolean): string {
  return JSON.stringify(nodes.map((node) => (rich ? replayRichBlock(node) ?? node : node)));
}
const hasRich = ({ nodes }: WorkBlocks) => nodes.every((node) => replayRichBlock(node) !== undefined);

export function versionChange(from: WorkBlocks, to: WorkBlocks): VersionChange {
  const work = mergeVersions(from.nodes, to.nodes);
  const { marks, atoms, blocks } = work;
  const has = (id: string, kind: "added" | "removed") => blocks.get(id) === kind || marks.get(id)?.some((mark) => mark.kind === kind) === true
    || [...atoms.get(id)?.values() ?? []].includes(kind);
  const kinds = [...blocks.values()];
  const whole = (kind: string) => kind === "added" || kind === "removed";
  const same = (id: string) => !marks.has(id) && !atoms.has(id) && !blocks.has(id);
  const count = (kind: "added" | "removed") => work.nodes.filter(({ id }) => has(id, kind)).length;
  const rich = hasRich(from) && hasRich(to);
  return {
    work, sources: [...to.sources, ...from.sources], added: count("added"), removed: count("removed"),
    changed: kinds.filter((kind) => !whole(kind)).length, other: kinds.some(whole),
    unchanged: new Set(work.nodes.filter(({ id }) => same(id)).map(({ id }) => id)),
    onlyShape: marks.size + atoms.size + blocks.size === 0 && contentOf(from, rich) !== contentOf(to, rich),
  };
}
