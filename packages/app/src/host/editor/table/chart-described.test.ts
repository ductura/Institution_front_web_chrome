import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { editorChecksOf } from "../../student/submission/editor-dialog/model";

import { chartsWithTable, describedCharts } from "./chart-described";
import { chartLink } from "./chart-link";

const schema = getSchema(createEditorExtensionsV5(""));
const tableId = "00000000-0000-4000-8000-000000000001";
const drawn = [["A", "7"], ["B", "9"]];

async function doc(rows: readonly (readonly string[])[]) {
  return schema.node("doc", null, [
    schema.node("table", { nodeId: tableId, rows, header: false, stripes: false, landscape: false }),
    schema.node("image", { alt: "", widthPercent: 60, align: "center", landscape: false, chartSource: await chartLink("bar", tableId, false, drawn) }),
  ]);
}

it("counts the automatic description of a chart while its table is unchanged", async () => {
  const work = await doc(drawn);
  const described = await describedCharts(work);
  expect([...described]).toEqual([...chartsWithTable(work)]);
  expect(described.size).toBe(1);
  expect(editorChecksOf(work, null, described).missingAlt).toBeUndefined();
});

it("asks for a description once the table no longer matches the chart", async () => {
  const work = await doc([["A", "7"], ["B", "10"]]);
  const described = await describedCharts(work);
  expect(described.size).toBe(0);
  expect(editorChecksOf(work, null, described).missingAlt?.count).toBe(1);
});
