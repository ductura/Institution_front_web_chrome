// A pasted table arrives unmarked, so a chart reads its first row as data. It is a header when the table says so, or
// when it holds text above the numbers; the student can change that where the chart is selected.
import { chartData } from "./table-chart";

export function firstRowIsHeader(rows: readonly (readonly string[])[]): boolean {
  const first = rows[0];
  const below = first && chartData(rows.slice(1), false);
  if (!below) return false;
  const numbers = new Set(chartData([first], false)?.series.map((series) => series.column));
  return below.series.every(({ column }) => !!first[column - 1]?.trim() && !numbers.has(column));
}
