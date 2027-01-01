import type { CSSProperties } from "react";

import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import type { ReviewBlock, TableChange } from "./model";
import { changesMessages as text } from "./messages.hr";
import styles from "./changes.module.css";

const cellKey = (row: number, column: number) => `${row}:${column}`;

function fillStyle(fill: string | undefined): CSSProperties | undefined {
  if (!fill || !/^#[0-9a-f]{6}$/i.test(fill)) return undefined;
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(fill.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
  return { backgroundColor: fill, color: luminance >= 0.179 ? "#000" : "#fff" };
}

function ReviewTable({ block }: { block: TableChange }) {
  const columns = block.rows[0]?.length ?? 0;
  const merges = (block.merges ?? []).filter(({ row, column, rowSpan, columnSpan }) =>
    row + rowSpan <= block.rows.length && column + columnSpan <= columns);
  const origins = new Map(merges.map((merge) => [cellKey(merge.row, merge.column), merge]));
  const covered = new Set<string>();
  for (const merge of origins.values()) {
    for (let row = merge.row; row < merge.row + merge.rowSpan; row += 1) {
      for (let column = merge.column; column < merge.column + merge.columnSpan; column += 1) {
        if (row !== merge.row || column !== merge.column) covered.add(cellKey(row, column));
      }
    }
  }
  const fills = new Map((block.cellFills ?? []).map(({ row, column, color }) => [cellKey(row, column), color]));
  return (<>
    <div className={styles.scrollable} role="region" aria-label={block.title ?? text.table} tabIndex={0}>
      <table className={styles.table} data-striped={block.stripes} data-landscape={block.landscape} data-lines={block.lineStyle}>
        <caption>
          {block.title ?? text.table}
          {block.source && <>{" "}<small className={styles.source}>{sourceLine(block.source)}</small></>}
        </caption>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((value, column) => {
                const key = cellKey(rowIndex, column);
                if (covered.has(key)) return null;
                const merge = origins.get(key);
                const header = block.header && rowIndex === 0;
                const Cell = header ? "th" : "td";
                return (
                  <Cell key={key} scope={header ? "col" : undefined} rowSpan={merge?.rowSpan} colSpan={merge?.columnSpan}
                    style={fillStyle(fills.get(key) ?? (header ? block.headerFill : undefined))}>{value}</Cell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {block.note && <p className={styles.note}>{block.note}</p>}
  </>);
}

export function ReviewBlockContent({ block }: { block: ReviewBlock }) {
  if (block.kind === "table") return <ReviewTable block={block} />;
  if (block.kind !== "codeBlock") return block.text;
  return (
    <figure className={styles.code}>
      {(block.caption || block.language) && <figcaption>{[block.caption, block.language].filter(Boolean).join(", ")}</figcaption>}
      <pre className={styles.scrollable} role="region" aria-label={text.code} tabIndex={0}><code>{block.text}</code></pre>
    </figure>
  );
}
