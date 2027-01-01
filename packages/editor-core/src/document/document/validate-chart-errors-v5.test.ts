// ED-POB-140 (contract v5 §2.7): error columns and a regression line of a chart, read as the server reads them.
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";
import { validateDocumentV5 } from "./validate-v4";

const source = (kind: string, more: object) => ({
  kind, tableId: "00000000-0000-4000-8000-0000000000aa", tableSha256: "0".repeat(64), ...more,
});
const image = (chartSource: object) => ({ type: "image", widthPercent: 50, align: "center", landscape: false, chartSource });
const read = (kind: string, more: object) => {
  const result = validateDocumentV5({ schemaVersion: 5, sources: [], nodes: [{ id: "00000000-0000-4000-8000-000000000001", ...image(source(kind, more)) }] });
  return result.ok ? (result.doc.nodes[0] as { chartSource?: object }).chartSource : result.errors.map((error) => error.code);
};

describe("error columns and regression of a chart", () => {
  it.each(["bar", "line", "scatter"])("keeps error columns of a %s chart in their order", (kind) => {
    expect(read(kind, { errorColumns: [3, 2] })).toEqual(source(kind, { errorColumns: [3, 2] }));
  });

  it("keeps a linear regression of a scatter chart", () => {
    expect(read("scatter", { regression: "linear" })).toEqual(source("scatter", { regression: "linear" }));
  });

  it("leaves a chart without them as it was", () => {
    expect(read("pie", {})).toEqual(source("pie", {}));
  });

  it.each([
    ["pie", { errorColumns: [1] }],
    ["bar", { errorColumns: [] }],
    ["bar", { errorColumns: [1, 1] }],
    ["bar", { errorColumns: [-1] }],
    ["bar", { errorColumns: [1.5] }],
    ["bar", { errorColumns: null }],
    ["line", { regression: "linear" }],
    ["scatter", { regression: "cubic" }],
    ["scatter", { regression: null }],
  ])("refuses on %s %j", (kind, more) => {
    expect(read(kind, more)).toEqual(["IMAGE_CHART_SOURCE_INVALID"]);
  });

  it("is kept in a recorded step", () => {
    const run = parseEditSteps(EDIT_STEP_FORMAT_V5, [
      { stepType: "replace", from: 0, to: 0, slice: { content: [{ ...image(source("scatter", { errorColumns: [2], regression: "linear" })), nodeId: null }] } },
    ]);
    expect(JSON.stringify(run)).toContain('"errorColumns":[2]');
    expect(JSON.stringify(run)).toContain('"regression":"linear"');
  });
});
