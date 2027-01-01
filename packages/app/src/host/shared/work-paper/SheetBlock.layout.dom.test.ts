// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { canonicalToTiptapV5 } from "@/editor";
import { replayBlocks } from "@/components/replay/replay-view";
import { SheetBlock } from "./SheetBlock";

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const layout = { lineSpacing: 200, spaceAfter: 240, shading: "grey", border: { sides: ["left"], style: "double", width: 24, color: "red" } };
const blocks = {
  paragraph: { type: "paragraph", id: id(1), children: [] },
  heading: { type: "heading", id: id(2), level: 2, children: [] },
  quote: { type: "quote", id: id(3), children: [] },
  bulletItem: { type: "bulletItem", id: id(4), children: [] },
  orderedItem: { type: "orderedItem", id: id(5), children: [] },
  box: { type: "box", kind: "definition", id: id(6), children: [{ type: "paragraph", id: id(7), children: [] }] },
};

/** The element that carries the words of a block: the block itself, or the paragraph inside a box. */
function drawn(block: object, box: boolean): HTMLElement {
  const json = canonicalToTiptapV5({ schemaVersion: 5, sources: [], nodes: [block] } as never);
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(createElement(SheetBlock, {
    node: replayBlocks(json)![0]!, focus: "on", edit: null, origins: null, pasteNow: false, sources: [],
  }));
  return host.querySelector(box ? "aside > p" : "p, li, h1, h2, h3") as HTMLElement;
}

for (const [name, block] of Object.entries(blocks)) {
  it(`draws the formatting of a ${name} on the read sheet, and nothing without it (ED-POB-118)`, () => {
    const box = name === "box";
    const plain = drawn(block, box);
    expect(plain.getAttribute("style") ?? "").not.toMatch(/line-height|border|background/);
    const formatted = box
      ? { ...block, children: [{ ...blocks.box.children[0]!, layout }] }
      : { ...block, layout };
    const style = drawn(formatted, box).getAttribute("style")!;
    expect(style).toContain("line-height:calc(var(--pg-single, 1.15) * 2)");
    expect(style).toContain("margin-block-end:calc(var(--pg-w, 49.6em) * 0.020159)");
    expect(style).toMatch(/border-left:max\(1px, [^;]+\) double #b31e14/);
    expect(style).toContain("background-color:#ebebeb");
    expect(style).not.toContain("border-top");
  });
}
