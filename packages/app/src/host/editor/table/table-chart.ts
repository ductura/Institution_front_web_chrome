import { MAX_IMAGE_ALT_CODE_POINTS, type ChartSource } from "../../../../../editor-core/src/document/document/schema";
import { parseDecimalText } from "../../../../../editor-core/src/sheet/formula/number";
import { tableHr as t } from "./messages.hr";
import { CHART_COLORS } from "./table-fills.ts";

export type ChartKind = ChartSource["kind"];
export type ChartData = {
  xTitle?: string;
  yTitle?: string;
  labels: string[];
  series: { name: string; column: number; trend: string; values: number[] }[];
};

export function numberOf(cell: string | undefined): number | null {
  const text = (cell ?? "").trim();
  // Croatian decimal comma, with optional thousands groups separated by dots or spaces.
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:,\d+)?|,\d+)$/u.test(text)) return null;
  return parseDecimalText(text.replace(/[. \u00a0\u202f]/gu, "").replace(",", ".").replace(/^\+/u, ""));
}

// TEH-43: a single numeric axis takes the full heading, including its unit.
// With multiple series use only a common explicit unit. Descriptive notes in
// parentheses and any unrecognised units stay in the individual legend entries.
function valueTitle(headings: string[]): string | undefined {
  if (headings.length === 1) return headings[0] || undefined;
  const units = headings.map((name) => {
    const suffix = /(?:\(([^()]+)\)|\[([^\[\]]+)\])$/u.exec(name);
    return (suffix?.[1] ?? suffix?.[2])?.trim();
  });
  const unit = units[0];
  if (!unit || !units.every((u) => u === unit)) return undefined;
  return /^(?:%|‰|€|EUR|°[CF]|[kMGTcmnµμ]?(?:g|m|s|L|l|A|V|W|Hz|Pa|J|N|K|mol|h|min)(?:[²³])?(?:\/(?:s|h|m|kg|L|l)[²³]?)?)$/u.test(unit) ? unit : undefined;
}

function trend(values: readonly (number | null)[]): string {
  const labels = t.chartTrends;
  if (values.includes(null)) return labels.incomplete;
  if (values.length < 2) return labels.single;
  let rises = false;
  let falls = false;
  for (let index = 1; index < values.length; index++) {
    if (values[index]! > values[index - 1]!) rises = true;
    if (values[index]! < values[index - 1]!) falls = true;
  }
  if (rises && falls) return labels.changing;
  return rises ? labels.rising : falls ? labels.falling : labels.steady;
}

/** Lowest and highest value of a complete, changing series; a gap is drawn as zero, so it has no range. */
function range({ trend: found, values }: ChartData["series"][number]): string {
  if (found === t.chartTrends.incomplete) return "";
  const low = values.reduce((a, b) => Math.min(a, b));
  const high = values.reduce((a, b) => Math.max(a, b));
  const text = (value: number) => String(value).replace(".", ",");
  return low === high ? "" : t.chartRange(text(low), text(high));
}

/** The cells the chart was drawn from, as written in the source table (TEH-46). */
export function chartTable(rows: readonly (readonly string[])[], header: boolean): { head: string[]; body: string[][] } | null {
  const data = chartData(rows, header);
  if (!data) return null;
  const columns = data.series.map((series) => series.column - 1);
  return {
    head: [(header && rows[0]![0]) || t.chartColumn(1), ...data.series.map((series) => series.name)],
    body: (header ? rows.slice(1) : rows).map((row) => [row[0] ?? "", ...columns.map((column) => row[column] ?? "")]),
  };
}

export function chartDescription(data: ChartData): string {
  let description: string = t.chartTrendIntro;
  for (const [index, series] of data.series.entries()) {
    const next = `${description} ${t.chartColumn(series.column)}: ${series.trend}${range(series)}.`;
    const suffix = index < data.series.length - 1 ? " " + t.chartTrendMore : "";
    if (next.length + suffix.length > MAX_IMAGE_ALT_CODE_POINTS) return description + " " + t.chartTrendMore;
    description = next;
  }
  return description;
}

export function chartData(rows: readonly (readonly string[])[], header: boolean): ChartData | null {
  const first = rows[0];
  const body = header ? rows.slice(1) : rows;
  if (!first || body.length === 0) return null;
  const headings: string[] = [];
  const series: ChartData["series"] = [];
  for (let column = 1; column < first.length; column += 1) {
    const values = body.map((row) => numberOf(row[column]));
    const numeric = values.filter((value) => value !== null).length;
    if (numeric < Math.ceil(body.length / 2)) continue;
    if (header) headings.push((first[column] ?? "").trim());
    const name = header ? first[column] || t.chartSeries(column) : t.chartColumn(column + 1);
    series.push({ name, column: column + 1, trend: trend(values), values: values.map((value) => value ?? 0) });
  }
  if (!series.length) return null;
  const xTitle = header ? first[0]?.trim() : undefined;
  const yTitle = valueTitle(headings);
  return { labels: body.map((row) => row[0] ?? ""), series, ...(xTitle && { xTitle }), ...(yTitle && { yTitle }) };
}

export const WIDTH = 1200;
export const HEIGHT = 700;
export const LEFT = 90;
export const RIGHT = WIDTH - 30;
export const TOP = 40;
export const color = (index: number) => CHART_COLORS[index % CHART_COLORS.length]!;

// TEH-131: colour is never the only mark, so a black and white print still tells the series apart.
// Lines of each hatch as [slope x, slope y]; an empty list is a solid fill. Five against six colours.
const HATCHES: readonly (readonly (readonly [number, number])[])[] = [[], [[1, -1]], [[1, 1]], [[1, 0]], [[1, 0], [0, 1]]];
const HATCH_STEP = 10;
const DASHES: readonly (readonly number[])[] = [[], [12, 6], [3, 5], [18, 6, 3, 6], [7, 4]];
/** Corners of the line markers as unit offsets; an empty list is a circle. */
const MARKERS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[-1, -1], [1, -1], [1, 1], [-1, 1]],
  [[0, -1.3], [1.2, 0.9], [-1.2, 0.9]],
  [[0, -1.4], [1.4, 0], [0, 1.4], [-1.4, 0]],
  [[0, 1.3], [1.2, -0.9], [-1.2, -0.9]],
];
const nth = <T>(list: readonly T[], index: number): T => list[index % list.length]!;

function fillSeries(ctx: CanvasRenderingContext2D, series: number, boxX: number, boxY: number, width: number, height: number) {
  ctx.fillStyle = color(series);
  ctx.fillRect(boxX, boxY, width, height);
  if (!nth(HATCHES, series).length) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, width, height);
  ctx.clip();
  strokeHatch(ctx, series, boxX, boxY, width, height);
  ctx.restore();
}

/** The hatch lines of a series over a box; the caller has clipped to the shape and restores afterwards. */
export function strokeHatch(ctx: CanvasRenderingContext2D, series: number, boxX: number, boxY: number, width: number, height: number) {
  const hatch = nth(HATCHES, series);
  if (!hatch.length) return;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const [dx, dy] of hatch) {
    if (dy === 0) {
      for (let y = boxY + HATCH_STEP / 2; y < boxY + height; y += HATCH_STEP) { ctx.moveTo(boxX, y); ctx.lineTo(boxX + width, y); }
    } else if (dx === 0) {
      for (let x = boxX + HATCH_STEP / 2; x < boxX + width; x += HATCH_STEP) { ctx.moveTo(x, boxY); ctx.lineTo(x, boxY + height); }
    } else {
      // Diagonals start outside the rectangle so the corners are covered; the clip trims them.
      for (let offset = 0; offset < width + height; offset += HATCH_STEP) {
        const bottomX = boxX + offset - (dy > 0 ? 0 : height);
        ctx.moveTo(bottomX, boxY + height);
        ctx.lineTo(bottomX - dy * height, boxY);
      }
    }
  }
  ctx.stroke();
}

export function drawMarker(ctx: CanvasRenderingContext2D, series: number, x: number, y: number) {
  const corners = nth(MARKERS, series);
  ctx.beginPath();
  if (!corners.length) ctx.arc(x, y, 6, 0, Math.PI * 2);
  corners.forEach(([dx, dy], index) => {
    if (index === 0) ctx.moveTo(x + dx * 6, y + dy * 6);
    else ctx.lineTo(x + dx * 6, y + dy * 6);
  });
  ctx.fill();
}

/** Five or so round ticks over the values, drawn between the pixels `from` (lowest) and `to`. */
export function axis(values: number[], from: number, to = TOP, zero = true) {
  let minimum = Math.min(...(zero ? [0] : []), ...values);
  let maximum = Math.max(...(zero ? [0] : []), ...values);
  // Without the zero, equal values would leave the axis no length.
  if (!zero && minimum === maximum) { const half = Math.abs(minimum) / 2 || 1; minimum -= half; maximum += half; }
  const largest = Math.max(maximum, -minimum);
  // Keep the five-tick calculation finite at the ends of JavaScript's number range.
  const factor = largest > 1e100 || (largest > 0 && largest < 1e-100) ? largest : 1;
  const min = minimum / factor;
  const max = maximum / factor;
  const raw = ((max - min) || 1) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const multiple = [1, 2, 5, 10].find((candidate) => raw / magnitude <= candidate) ?? 10;
  const step = multiple * magnitude;
  const low = Math.floor(min / step);
  const high = Math.ceil(max / step) || 1;
  const at = (units: number) => from + (units - low) * (to - from) / (high - low);
  return {
    low, high, bottom: from,
    y: (value: number) => at(value / factor / step),
    tick: (index: number) => {
      const value = index * step * factor;
      return { label: (factor === 1 ? String(Math.round(value * 1000) / 1000) : value.toExponential(2)).replace(".", ","),
        y: at(index) };
    },
  };
}

export function drawAxes(ctx: CanvasRenderingContext2D, scale: ReturnType<typeof axis>) {
  const { bottom } = scale;
  ctx.textAlign = "right";
  ctx.strokeStyle = "#d9d9d9";
  for (let index = scale.low; index <= scale.high; index += 1) {
    const tick = scale.tick(index);
    const y = Math.round(tick.y) + 0.5;
    ctx.beginPath();
    ctx.moveTo(LEFT, y);
    ctx.lineTo(RIGHT, y);
    ctx.stroke();
    ctx.fillText(tick.label, LEFT - 12, y);
  }
  ctx.strokeStyle = "#333";
  ctx.beginPath();
  ctx.moveTo(LEFT + 0.5, TOP);
  ctx.lineTo(LEFT + 0.5, bottom);
  ctx.lineTo(RIGHT, bottom + 0.5);
  ctx.stroke();
}

function drawSeries(ctx: CanvasRenderingContext2D, data: ChartData, kind: "bar" | "line", scale: ReturnType<typeof axis>) {
  const { bottom } = scale;
  const groupWidth = (RIGHT - LEFT) / data.labels.length;
  const barWidth = Math.min(90, groupWidth * 0.8 / data.series.length);
  const x = (index: number) => LEFT + groupWidth * (index + 0.5);
  ctx.textAlign = "center";
  data.labels.forEach((value, index) => {
    ctx.fillText(value.length > 16 ? `${value.slice(0, 15)}…` : value, x(index), bottom + 26);
  });
  data.series.forEach(({ values }, series) => {
    ctx.fillStyle = color(series);
    if (kind === "bar") {
      values.forEach((value, index) => {
        const left = x(index) - barWidth * (data.series.length / 2 - series);
        const start = scale.y(Math.max(value, 0));
        const end = scale.y(Math.min(value, 0));
        const gap = Math.min(2, barWidth / 4);
        fillSeries(ctx, series, left + gap, start, barWidth - 2 * gap, Math.max(1, end - start));
      });
      return;
    }
    ctx.strokeStyle = color(series);
    ctx.lineWidth = 3;
    ctx.setLineDash([...nth(DASHES, series)]);
    ctx.beginPath();
    values.forEach((value, index) => {
      if (index === 0) ctx.moveTo(x(index), scale.y(value));
      else ctx.lineTo(x(index), scale.y(value));
    });
    ctx.stroke();
    ctx.setLineDash([]);
    values.forEach((value, index) => drawMarker(ctx, series, x(index), scale.y(value)));
  });
}

/** The swatch repeats the mark of the series in this kind of chart (TEH-131). */
export function drawLegend(ctx: CanvasRenderingContext2D, data: { series: readonly { name: string }[] }, kind: "bar" | "line" | "scatter") {
  let left = LEFT;
  ctx.textAlign = "left";
  for (const [index, { name }] of data.series.entries()) {
    const swatch = kind === "line" ? 56 : 26;
    if (kind === "bar") {
      fillSeries(ctx, index, left, HEIGHT - 46, swatch, swatch);
    } else if (kind === "line") {
      ctx.fillStyle = ctx.strokeStyle = color(index);
      ctx.lineWidth = 3;
      ctx.setLineDash([...nth(DASHES, index)]);
      ctx.beginPath();
      ctx.moveTo(left, HEIGHT - 33);
      ctx.lineTo(left + swatch, HEIGHT - 33);
      ctx.stroke();
      ctx.setLineDash([]);
      drawMarker(ctx, index, left + swatch / 2, HEIGHT - 33);
    } else {
      ctx.fillStyle = color(index);
      drawMarker(ctx, index, left + swatch / 2, HEIGHT - 33);
    }
    ctx.fillStyle = "#333";
    ctx.fillText(name, left + swatch + 8, HEIGHT - 33);
    left += swatch + 28 + ctx.measureText(name).width;
  }
}

/** A white canvas with the chart's font, drawn on by `draw` and written as a PNG. */
export async function canvasPng(document: Document, draw: (ctx: CanvasRenderingContext2D) => void): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.font = '28px "Times New Roman", serif';
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#333";
  ctx.lineWidth = 1;
  draw(ctx);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export const chartPng = (document: Document, data: ChartData, kind: "bar" | "line") => canvasPng(document, (ctx) => {
  const bottom = HEIGHT - (data.xTitle ? 140 : 110);
  const scale = axis(data.series.flatMap((series) => series.values), bottom);
  if (data.yTitle) {
    ctx.textAlign = "left";
    ctx.fillText(data.yTitle, LEFT, 18, RIGHT - LEFT);
  }
  if (data.xTitle) {
    ctx.textAlign = "center";
    ctx.fillText(data.xTitle, (LEFT + RIGHT) / 2, bottom + 60, RIGHT - LEFT);
  }
  drawAxes(ctx, scale);
  drawSeries(ctx, data, kind, scale);
  drawLegend(ctx, data, kind);
});
