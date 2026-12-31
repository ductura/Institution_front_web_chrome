// A chart drawn from a table has an automatic description for a screen reader (image/image-view.ts),
// but only while its data still match the table it was drawn from.
import type { Node } from "@tiptap/pm/model";

import type { ChartSource } from "../../../../../editor-core/src/document/document/schema";

import { chartLink, linkedTableId } from "./chart-link";
import { chartData } from "./table-chart";

type Linked = { pos: number; link: ChartSource; header: boolean; rows: readonly (readonly string[])[] };

function linkedCharts(doc: Node): Linked[] {
  const tables = new Map<string, Node>();
  const images: { pos: number; link: ChartSource }[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "table" && typeof node.attrs.nodeId === "string") tables.set(node.attrs.nodeId, node);
    if (node.type.name === "image" && linkedTableId(node.attrs.chartSource)) images.push({ pos, link: node.attrs.chartSource as ChartSource });
  });
  return images.flatMap(({ pos, link }) => {
    const table = tables.get(link.tableId);
    return table ? [{ pos, link, header: table.attrs.header === true, rows: table.attrs.rows as Linked["rows"] }] : [];
  });
}

/** Positions of the charts whose table is in the text; the data are not yet compared. */
export function chartsWithTable(doc: Node): ReadonlySet<number> {
  return new Set(linkedCharts(doc).map((chart) => chart.pos));
}

/** Positions of the charts that have a description now: the table is unchanged and its values can be read. */
export async function describedCharts(doc: Node): Promise<ReadonlySet<number>> {
  const checked = await Promise.all(linkedCharts(doc).map(async ({ pos, link, header, rows }) => {
    try {
      const { tableSha256 } = await chartLink(link.kind, link.tableId, header, rows);
      return tableSha256 === link.tableSha256 && chartData(rows, header) ? pos : null;
    } catch {
      return null;
    }
  }));
  return new Set(checked.filter((pos) => pos !== null));
}
