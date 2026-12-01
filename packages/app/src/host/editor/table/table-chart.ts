import { parseDecimalText } from "../../../../../editor-core/src/sheet/formula/number";
import { tableHr as t } from "./messages.hr";

export type ChartKind = "bar" | "line";
export type ChartData = {
  labels: string[];
  series: { name: string; values: number[] }[];
};

function numberOf(cell: string | undefined): number | null {
  const text = (cell ?? "").trim();
  // Croatian decimal comma, with optional thousands groups separated by dots or spaces.
  if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:,\d+)?|,\d+)$/u.test(text)) return null;
  return parseDecimalText(text.replace(/[. \u00a0\u202f]/gu, "").replace(",", ".").replace(/^\+/u, ""));
}

export function chartData(rows: readonly (readonly string[])[], header: boolean): ChartData | null {
  const first = rows[0];
  const body = header ? rows.slice(1) : rows;
  if (!first || body.length === 0) return null;
  const series: ChartData["series"] = [];
  for (let column = 1; column < first.length; column += 1) {
    const values = body.map((row) => numberOf(row[column]));
    const numeric = values.filter((value) => value !== null).length;
    if (numeric < Math.ceil(body.length / 2)) continue;
    const name = header ? first[column] || t.chartSeries(column) : t.chartColumn(column + 1);
    series.push({ name, values: values.map((value) => value ?? 0) });
  }
  return series.length ? { labels: body.map((row) => row[0] ?? ""), series } : null;
}

const WIDTH = 1200;
const HEIGHT = 700;
const LEFT = 90;
const RIGHT = WIDTH - 30;
const TOP = 40;
const BOTTOM = HEIGHT - 110;
const COLORS = ["#2f5d8a", "#c26a2d", "#5a8f5a", "#8b5a9e", "#7a7a7a", "#b8a03a"] as const;
const color = (index: number) => COLORS[index % COLORS.length]!;

function axis(values: number[]) {
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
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
  return {
    low, high,
    y: (value: number) => BOTTOM - (value / factor / step - low) * (BOTTOM - TOP) / (high - low),
    tick: (index: number) => {
      const value = index * step * factor;
      return { label: (factor === 1 ? String(Math.round(value * 1000) / 1000) : value.toExponential(2)).replace(".", ","),
        y: BOTTOM - (index - low) * (BOTTOM - TOP) / (high - low) };
    },
  };
}

function drawAxes(ctx: CanvasRenderingContext2D, scale: ReturnType<typeof axis>) {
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
  ctx.lineTo(LEFT + 0.5, BOTTOM);
  ctx.lineTo(RIGHT, BOTTOM + 0.5);
  ctx.stroke();
}

function drawSeries(ctx: CanvasRenderingContext2D, data: ChartData, kind: ChartKind, scale: ReturnType<typeof axis>) {
  const groupWidth = (RIGHT - LEFT) / data.labels.length;
  const barWidth = Math.min(90, groupWidth * 0.8 / data.series.length);
  const x = (index: number) => LEFT + groupWidth * (index + 0.5);
  ctx.textAlign = "center";
  data.labels.forEach((value, index) => {
    ctx.fillText(value.length > 16 ? `${value.slice(0, 15)}…` : value, x(index), BOTTOM + 26);
  });
  data.series.forEach(({ values }, series) => {
    ctx.fillStyle = color(series);
    if (kind === "bar") {
      values.forEach((value, index) => {
        const left = x(index) - barWidth * (data.series.length / 2 - series);
        const start = scale.y(Math.max(value, 0));
        const end = scale.y(Math.min(value, 0));
        const gap = Math.min(2, barWidth / 4);
        ctx.fillRect(left + gap, start, barWidth - 2 * gap, Math.max(1, end - start));
      });
      return;
    }
    ctx.strokeStyle = color(series);
    ctx.lineWidth = 3;
    ctx.beginPath();
    values.forEach((value, index) => {
      if (index === 0) ctx.moveTo(x(index), scale.y(value));
      else ctx.lineTo(x(index), scale.y(value));
    });
    ctx.stroke();
    values.forEach((value, index) => {
      ctx.beginPath();
      ctx.arc(x(index), scale.y(value), 6, 0, Math.PI * 2);
      ctx.fill();
    });
  });
}

function drawLegend(ctx: CanvasRenderingContext2D, data: ChartData) {
  let left = LEFT;
  ctx.textAlign = "left";
  for (const [index, { name }] of data.series.entries()) {
    ctx.fillStyle = color(index);
    ctx.fillRect(left, HEIGHT - 44, 22, 22);
    ctx.fillStyle = "#333";
    ctx.fillText(name, left + 30, HEIGHT - 33);
    left += 50 + ctx.measureText(name).width;
  }
}

export async function chartPng(document: Document, data: ChartData, kind: ChartKind): Promise<Blob | null> {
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
  const scale = axis(data.series.flatMap((series) => series.values));
  drawAxes(ctx, scale);
  drawSeries(ctx, data, kind, scale);
  drawLegend(ctx, data);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
