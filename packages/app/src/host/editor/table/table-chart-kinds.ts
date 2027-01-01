// ED-POB-140: the scatter and pie charts of a table, and the one way in to every kind (v5 §2.7: the client checks
// that the data fits the kind, and when it does not, says why instead of drawing).
import { MAX_IMAGE_ALT_CODE_POINTS } from "../../../../../editor-core/src/document/document/schema";
import { tableHr as t } from "./messages.hr";
import { axis, canvasPng, chartData, chartDescription, chartPng, color, drawAxes, drawLegend, drawMarker, numberOf, strokeHatch, HEIGHT, LEFT, RIGHT, type ChartKind } from "./table-chart";

export type ChartDrawing = {
  description: string;
  /** What the student should know about what was left out. */
  note?: string;
  png: (document: Document) => Promise<Blob | null>;
};
type Outcome = ChartDrawing | { error: string };
type Rows = readonly (readonly string[])[];

const shown = (value: number) => String(value).replace(".", ",");
const span = (values: number[]) => [shown(values.reduce((a, b) => Math.min(a, b))), shown(values.reduce((a, b) => Math.max(a, b)))] as const;
const short = (value: string, length: number) => (value.length > length ? `${value.slice(0, length - 1)}…` : value);

/** As many whole sentences as the description may hold. */
function fitted(parts: string[]): string {
  let text = parts[0]!;
  for (const part of parts.slice(1)) {
    if (text.length + part.length + 1 + t.chartTrendMore.length + 1 > MAX_IMAGE_ALT_CODE_POINTS) return `${text} ${t.chartTrendMore}`;
    text = `${text} ${part}`;
  }
  return text;
}

function scatter(rows: Rows, header: boolean): Outcome {
  const body = header ? rows.slice(1) : rows;
  const x = body.map((row) => numberOf(row[0]));
  const drawn = new Set<number>();
  const series = (rows[0] ?? []).slice(1).flatMap((heading, index) => {
    const column = index + 1;
    const points = body.flatMap((row, at): [number, number, number][] => {
      const y = numberOf(row[column]);
      return x[at] === null || y === null ? [] : [[x[at]!, y, at]];
    });
    if (points.length < 2) return [];
    for (const [, , at] of points) drawn.add(at);
    return [{ name: header ? heading || t.chartSeries(column + 1) : t.chartColumn(column + 1), points }];
  });
  if (!series.length) return { error: t.chartNeedsPoints };
  const xTitle = header ? rows[0]![0]?.trim() : undefined;
  const yTitle = header && series.length === 1 ? series[0]!.name : undefined;
  const omitted = body.length - drawn.size;
  return {
    description: fitted([t.chartScatterIntro, ...series.map(({ name, points }) =>
      t.chartScatterSeries(name, points.length, ...span(points.map((point) => point[0])), ...span(points.map((point) => point[1]))))]),
    ...(omitted > 0 && { note: t.chartOmitted(omitted) }),
    png: (document) => canvasPng(document, (ctx) => {
      const bottom = HEIGHT - 140;
      const all = series.flatMap(({ points }) => points);
      const up = axis(all.map((point) => point[1]), bottom, undefined, false);
      const across = axis(all.map((point) => point[0]), LEFT + 20, RIGHT - 20, false);
      ctx.textAlign = "left";
      if (yTitle) ctx.fillText(yTitle, LEFT, 18, RIGHT - LEFT);
      ctx.textAlign = "center";
      if (xTitle) ctx.fillText(xTitle, (LEFT + RIGHT) / 2, bottom + 60, RIGHT - LEFT);
      for (let index = across.low; index <= across.high; index += 1) {
        const tick = across.tick(index);
        ctx.fillText(tick.label, tick.y, bottom + 26);
      }
      drawAxes(ctx, up);
      series.forEach(({ points }, index) => {
        ctx.fillStyle = color(index);
        for (const [px, py] of points) drawMarker(ctx, index, across.y(px), up.y(py));
      });
      drawLegend(ctx, { series }, "scatter");
    }),
  };
}

function pie(rows: Rows, header: boolean): Outcome {
  const data = chartData(rows, header);
  if (!data || data.series.length !== 1) return { error: t.chartPieOneColumn };
  const { column, name } = data.series[0]!;
  const body = header ? rows.slice(1) : rows;
  const values = body.map((row) => numberOf(row[column - 1]));
  const bad = values.findIndex((value) => value === null || value < 0);
  if (bad >= 0) return { error: t.chartPieRow(bad + (header ? 2 : 1)) };
  // Scaled by the largest first, so that the sum of huge values stays a number.
  const largest = (values as number[]).reduce((a, b) => Math.max(a, b), 0);
  if (largest === 0) return { error: t.chartPieZero };
  const scaled = (values as number[]).map((value) => value / largest);
  const sum = scaled.reduce((a, b) => a + b, 0);
  const slices = scaled.map((value, index) => ({
    label: data.labels[index] || t.chartSeries(index + 1), part: value / sum,
    percent: shown(Math.round(value / sum * 1000) / 10),
  }));
  return {
    description: fitted([t.chartPieIntro(name), ...slices.map(({ label, percent }) => `${label}: ${percent} %.`)]),
    png: (document) => canvasPng(document, (ctx) => {
      const step = Math.min(48, (HEIGHT - 60) / slices.length);
      let from = -Math.PI / 2;
      ctx.textAlign = "left";
      ctx.font = `${Math.min(28, Math.max(10, step * 0.75))}px "Times New Roman", serif`;
      slices.forEach(({ label, part, percent }, index) => {
        const to = from + part * Math.PI * 2;
        // A seventh slice must not take the colour of the first, which it would stand beside.
        const fill = color(index === slices.length - 1 && index % 6 === 0 && index > 0 ? 3 : index);
        // Nor, in black and white, its hatch: every fifth one is solid like the first.
        const hatch = index === slices.length - 1 && index % 5 === 0 && index > 0 ? 2 : index;
        const outline = () => {
          ctx.beginPath();
          ctx.moveTo(360, HEIGHT / 2);
          ctx.arc(360, HEIGHT / 2, 300, from, to);
          ctx.closePath();
        };
        ctx.fillStyle = fill;
        outline();
        ctx.fill();
        ctx.save();
        ctx.clip();
        strokeHatch(ctx, hatch, 60, HEIGHT / 2 - 300, 600, 600);
        ctx.restore();
        outline();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.stroke();
        from = to;
        const middle = 40 + index * step;
        const side = step * 0.6;
        ctx.fillRect(720, middle - step * 0.3, side, side);
        ctx.save();
        ctx.beginPath();
        ctx.rect(720, middle - step * 0.3, side, side);
        ctx.clip();
        strokeHatch(ctx, hatch, 720, middle - step * 0.3, side, side);
        ctx.restore();
        ctx.fillStyle = "#333";
        ctx.fillText(`${short(label, 28)}: ${percent} %`, 720 + step, middle, WIDTH_OF_LEGEND - step);
      });
    }),
  };
}
const WIDTH_OF_LEGEND = 460;

export function chartDrawing(rows: Rows, header: boolean, kind: ChartKind): Outcome {
  if (kind === "scatter") return scatter(rows, header);
  if (kind === "pie") return pie(rows, header);
  const data = chartData(rows, header);
  if (!data) return { error: t.chartNeedsNumbers };
  return { description: chartDescription(data), png: (document) => chartPng(document, data, kind) };
}
