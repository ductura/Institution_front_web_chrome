import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../../editor-core/src/editor/schema";
import { checkRows, editorChecksOf, verdictOf } from "./model";

for (const extensions of [createEditorExtensionsV4, createEditorExtensionsV5]) {
  describe(extensions.name, () => {
    const schema = getSchema(extensions());
    const check = (sources: (string | null)[]) => {
      const images = sources.map(source => schema.node("image", {
        title: "Vrt", alt: "Tri gredice", source, widthPercent: 100, align: "center", landscape: false,
      }));
      return checkRows({
        online: true, stageUnavailable: false, timing: { kind: "open" },
        work: { kind: "ready", documentId: "rad", revision: 1, nodes: [] },
        editor: editorChecksOf(schema.node("doc", null, images)),
      });
    };
    it("warns once and points to the first uncredited picture even with a caption and description", () => {
      const { warns, blocks } = check(["Izrada autora", "  ", null]);
      const rows = warns.filter(row => row.id === "image-source");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ severity: "warn", go: { kind: "pos", pos: 1 } });
      expect(rows[0]?.detail).toContain("2");
      expect(verdictOf(blocks, warns, false)).toBe("warnings");
    });
    it("clears the warning when each picture has a source", () => {
      expect(check(["Izrada autora", "Arhiv grada"]).warns.some(row => row.id === "image-source")).toBe(false);
    });
  });
}

it("OC-343: gives pictures without a right of use their own row, however much advice stands before them", () => {
  const schema = getSchema(createEditorExtensionsV5());
  const image = schema.node("image", { title: "Vrt", alt: "Tri gredice", source: "Arhiv", widthPercent: 100, align: "center", landscape: false });
  const short = Array.from({ length: 9 }, () => schema.node("paragraph", null, [schema.text("Kratko.")]));
  const { warns, blocks } = checkRows({
    online: true, stageUnavailable: false, timing: { kind: "open" },
    work: { kind: "ready", documentId: "rad", revision: 1, nodes: [] },
    editor: editorChecksOf(schema.node("doc", null, [...short, image, image])),
  });
  const rows = warns.filter((row) => row.id === "image-right");
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ severity: "warn", go: { kind: "pos", pos: short.reduce((sum, node) => sum + node.nodeSize, 0) } });
  expect(rows[0]?.detail).toContain("2");
  expect(warns.filter((row) => row.title === "Slika")).toHaveLength(0);
  expect(blocks).toEqual([]);
});
