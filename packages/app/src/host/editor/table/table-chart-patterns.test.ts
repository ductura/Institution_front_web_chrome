import { expect, test } from "vitest";
import { chartPng, type ChartData, type ChartKind } from "./table-chart";

/** Every canvas call and assignment as text, without colours: what a black and white print keeps. */
async function marks(kind: ChartKind, count: number): Promise<string[]> {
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
