import { expect, test } from "vitest";
import { chartPng, type ChartData } from "./table-chart";
import { chartDrawing } from "./table-chart-kinds";

/** Every canvas call and assignment as text, without colours: what a black and white print keeps. */
async function marks(kind: "bar" | "line", count: number): Promise<string[]> {
  const log: string[] = [];
  const state: Record<string, unknown> = {};
  const context = new Proxy(state, {
    get: (_, name: string) => name === "measureText" ? () => ({ width: 40 }) : name in state ? state[name]
      : (...args: unknown[]) => log.push(`${name} ${JSON.stringify(args)}`),
    set: (_, name: string, value) => { state[name] = value; return true; },
  });
  const canvas = { getContext: () => context, toBlob: (done: (blob: Blob) => void) => done(new Blob()) };
  const data: ChartData = {
    labels: ["a", "b"],
    series: Array.from({ length: count }, (_, index) => ({ name: `M${index}`, column: index + 2, trend: "", values: [2, 3] })),
  };
  await chartPng({ createElement: () => canvas } as unknown as Document, data, kind);
  // The legend entry of a series is what was drawn between the previous name (or the plot) and its own name.
  const names = data.series.map(({ name }) => log.findIndex((line) => line.startsWith(`fillText ["${name}"`)));
  const first = log.lastIndexOf('fillText ["b",482.5,616]');
  return names.map((end, index) => {
    const entry = log.slice((index ? names[index - 1]! : first) + 1, end);
    // Positions differ between entries anyway, so compare the kinds of calls and their direction only.
    let previous: number[] = [];
    return entry.map((line) => {
      const [call, json] = line.split(/ (.*)/s) as [string, string];
      const args = JSON.parse(json) as number[];
      if (call === "setLineDash") return line;
      if (call === "moveTo") previous = args;
      if (call === "lineTo") return `lineTo ${Math.sign(args[0]! - previous[0]!)} ${Math.sign(args[1]! - previous[1]!)}`;
      return call;
    }).join("|");
  });
}

test.each(["bar", "line"] as const)("TEH-131: the %s chart legend tells five series apart without colour", async (kind) => {
  const entries = await marks(kind, 5);
  expect(entries.every((entry) => entry.length > 0)).toBe(true);
  expect(new Set(entries).size).toBe(5);
});

test("TEH-131: scatter series and pie slices are told apart without colour", async () => {
  const rows = [["x", "a", "b", "c", "d", "e"], ["1", "2", "3", "4", "5", "6"], ["2", "3", "4", "5", "6", "7"]];
  expect(new Set((await drawn(rows, "scatter", "fillText [\"")).slice(-5)).size).toBe(5);
  const pie = [["n", "v"], ...["a", "b", "c", "d", "e", "f"].map((name) => [name, "1"])];
  // What follows the swatch square is its hatch.
  const slices = (await drawn(pie, "pie", "fillText [\"")).map((entry) => entry.split("fillRect").at(-1));
  expect(new Set(slices.slice(0, 5)).size).toBe(5);
  // The sixth slice stands beside the first one.
  expect(slices[5]).not.toBe(slices[0]);
});

/** The marks (no colours, no positions) that precede each text, which is what closes a legend entry. */
async function drawn(rows: string[][], kind: "scatter" | "pie", text: string): Promise<string[]> {
  const log: string[] = [];
  const context = new Proxy({} as Record<string, unknown>, {
    get: (state, name: string) => name === "measureText" ? () => ({ width: 40 }) : name in state ? state[name]
      : (...args: unknown[]) => log.push(`${name} ${JSON.stringify(args)}`),
  });
  const canvas = { getContext: () => context, toBlob: (done: (blob: Blob) => void) => done(new Blob()) };
  const outcome = chartDrawing(rows, true, kind);
  if ("error" in outcome) throw new Error(outcome.error);
  await outcome.png({ createElement: () => canvas } as unknown as Document);
  const entries: string[] = [];
  let entry: string[] = [];
  let start = [0, 0];
  for (const line of log) {
    if (line.startsWith(text)) { entries.push(entry.join("|")); entry = []; continue; }
    const [call, json] = line.split(/ (.*)/s) as [string, string];
    const args = JSON.parse(json) as number[];
    if (call === "moveTo") start = args;
    entry.push(call === "lineTo" ? `lineTo ${Math.sign(args[0]! - start[0]!)} ${Math.sign(args[1]! - start[1]!)}` : call);
  }
  return entries;
}
