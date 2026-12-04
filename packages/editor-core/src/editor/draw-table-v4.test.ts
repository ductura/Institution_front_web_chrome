// @vitest-environment jsdom
// ED-CIJELI (C-60): the drawn table block shows merges (colspan, rowspan, covered cells skipped) and fills.
// Synthetic cells only.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4 } from "./schema";

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; });

function drawn(attrs: Record<string, unknown>): HTMLElement {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({
    element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [{ type: "table", attrs: { header: true, stripes: false, landscape: false, ...attrs } }, { type: "paragraph" }] } as JSONContent,
  });
  return element;
}

describe("drawn table block (C-60)", () => {
  it("draws a merge as one cell with spans and skips the cells it covers", () => {
    const el = drawn({
      rows: [["h1", "h2", "h3"], ["a", "", "c"], ["", "", "f"]],
      merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 2 }],
    });
    const rows = [...el.querySelectorAll("tr")];
    expect(rows.map((r) => r.children.length)).toEqual([3, 2, 1]);
    const merged = el.querySelector('[data-row="1"][data-col="0"]')!;
    expect(merged.getAttribute("rowspan")).toBe("2");
    expect(merged.getAttribute("colspan")).toBe("2");
    expect(merged.textContent).toBe("a");
    expect(el.querySelector('[data-row="1"][data-col="1"]')).toBeNull();
    expect(el.querySelector('[data-row="1"][data-col="2"]')!.textContent).toBe("c");
  });

  it("draws an unmerged table without spans and puts fills on header and cells", () => {
    const el = drawn({ rows: [["h", "i"], ["a", "b"]], headerFill: "#fff3a3", cellFills: [{ row: 1, column: 1, color: "#d9f2d0" }] });
    expect(el.querySelectorAll("[rowspan], [colspan]")).toHaveLength(0);
    expect(el.querySelectorAll("tr > *")).toHaveLength(4);
    expect(el.querySelector("th")!.getAttribute("style")).toContain("rgb(255, 243, 163)");
    expect(el.querySelector('[data-row="1"][data-col="1"]')!.getAttribute("style")).toContain("rgb(217, 242, 208)");
    expect(el.querySelector('[data-row="1"][data-col="0"]')!.getAttribute("style")).toBeNull();
  });

  it("keeps the stored fields exact: a merge survives a render", () => {
    const el = drawn({ rows: [["a", "b"]], merges: [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }] });
    const fields = JSON.parse(el.querySelector('[data-atom="table"]')!.getAttribute("data-fields")!);
    expect(fields.merges).toEqual([{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }]);
  });
});
