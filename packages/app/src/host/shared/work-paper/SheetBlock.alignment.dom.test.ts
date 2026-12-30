// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "@/editor";
import { replayBlocks, replayBlockWith, replayRichBlock } from "@/components/replay/replay-view";
import { SheetBlock } from "./SheetBlock";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const outer = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

for (const box of [false, true]) {
  for (const [version, align, expected] of [
    [4, undefined, ""], [5, undefined, "left"], [5, "left", "left"],
    [5, "center", "center"], [5, "right", "right"], [5, "justify", "justify"],
  ] as const) {
    it(`renders v${version} ${align ?? "default"} alignment without adding an attribute to the record, box=${box}`, () => {
      const paragraph = { type: "paragraph", id, children: [], ...(align && { align }) };
      const node = box ? { type: "box", kind: "definition", id: outer, children: [paragraph] } : paragraph;
      const toEditor = version === 4 ? canonicalToTiptapV4 : canonicalToTiptapV5;
      const json = toEditor({ schemaVersion: version, sources: [], nodes: [node] } as never);
      const before = JSON.stringify(json);
      const original = replayBlocks(json)![0]!;
      const rich = replayRichBlock(original)!;
      const copy = rich.type === "box" ? { ...rich, children: rich.children.map(p => ({ ...p })) } : { ...rich };
      for (const current of [original, replayBlockWith(original, original.children, copy)]) {
        const host = document.createElement("div");
        host.innerHTML = renderToStaticMarkup(createElement(SheetBlock, {
          node: current, focus: "on", edit: null, origins: null, pasteNow: false, sources: [],
        }));
        expect(host.querySelector("p")!.style.textAlign).toBe(expected);
        expect(replayRichBlock(current)).toStrictEqual(node);
      }
      expect(JSON.stringify(json)).toBe(before);
    });
  }
}

it("indents only the inner paragraphs that have a positive indent", () => {
  const values = [undefined, 0, 1, 2, 3, 4, 5];
  const children = values.map((indent, i) => ({
    type: "paragraph", id: id.slice(0, -1) + i, children: [], ...(indent !== undefined && { indent }),
  }));
  const box = { type: "box", kind: "definition", id: outer, children };
  const json = canonicalToTiptapV5({ schemaVersion: 5, sources: [], nodes: [box] } as never);
  const node = replayBlocks(json)![0]!;
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(createElement(SheetBlock, {
    node, focus: "on", edit: null, origins: null, pasteNow: false, sources: [],
  }));
  expect(host.querySelector("aside")!.hasAttribute("data-indent")).toBe(false);
  const paragraphs = [...host.querySelectorAll("aside > p")];
  expect(paragraphs.map(p => p.getAttribute("data-indent"))).toEqual([null, null, "1", "2", "3", "4", "5"]);
  expect(paragraphs.map(p => (p as HTMLElement).style.getPropertyValue("--paragraph-step"))).toEqual(["", "", "1", "2", "3", "4", "5"]);
  expect(replayRichBlock(node)).toStrictEqual(box);
});
