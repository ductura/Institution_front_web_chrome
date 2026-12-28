// The one list of the table's colours. Every fill is light enough for the dark text of the sheet and of print; the chart
// draws lines and columns, so it has its own strong colours.
export const TABLE_FILLS = [
  "#fff3a3", "#ffe9a8", "#d9f2d0", "#d6e8fb", "#f6d9e6", "#e6e6e6",
  "#fbdcc8", "#f8d3d0", "#e4dbf5", "#cdeeea", "#ebe5cf", "#d3dbe5",
] as const;

export const FILL_NAMES: Readonly<Record<string, string>> = {
  "#fff3a3": "žuta", "#ffe9a8": "svijetlonarančasta", "#d9f2d0": "zelena", "#d6e8fb": "plava", "#f6d9e6": "ružičasta", "#e6e6e6": "siva",
  "#fbdcc8": "breskvasta", "#f8d3d0": "crvenkasta", "#e4dbf5": "ljubičasta", "#cdeeea": "tirkizna", "#ebe5cf": "pješčana", "#d3dbe5": "plavosiva",
};

export const CHART_COLORS = ["#2f5d8a", "#c26a2d", "#5a8f5a", "#8b5a9e", "#7a7a7a", "#b8a03a"] as const;

const RECENT = 6;
let recent: readonly string[] = [];
/** The colours used last, the newest first; kept while the page is open. */
export const recentFills = (): readonly string[] => recent;
export function rememberFill(color: string | null): void {
  if (color) recent = [color, ...recent.filter((used) => used !== color)].slice(0, RECENT);
}
