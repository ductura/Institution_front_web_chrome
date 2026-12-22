// @vitest-environment jsdom
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { anchorForSelection, placeAnchor } from "@/components/teacher/comment-place";
import { selectedRange, selectInBlock } from "@/components/teacher/selection";
import type { CanonicalDocumentV3, NodeId, SourceId } from "@/domain/document";
import { TextElementsView } from "./TextElements";
import { buildElements } from "./model";

const nodeId = "22222222-2222-4222-8222-222222222222" as NodeId;
const doc: CanonicalDocumentV3 = {
  schemaVersion: 3, sources: [],
  nodes: [{ type: "paragraph", id: nodeId, children: [
    { type: "text", text: "🌱 Prvi ", marks: ["bold"] },
    { type: "citation", sourceId: "33333333-3333-4333-8333-333333333333" as SourceId },
    { type: "footnote", text: "Bilješka" },
    { type: "text", text: "drugi", marks: ["italic"] },
  ] }],
};

afterEach(() => { document.body.replaceChildren(); });

it("preserves overlapping comment text, formatting and live labels, including UTF-16 offsets", () => {
  const marks = [{ nodeId, start: 5, end: 13 }, { nodeId, start: 3, end: 9 }];
  document.body.innerHTML = renderToStaticMarkup(h(TextElementsView, { elements: buildElements(doc), marks }));
  const block = document.querySelector<HTMLElement>("[data-node-id]")!;
  expect(Array.from(block.querySelectorAll("mark"), el => el.textContent).join("")).toBe("Prvi drugi");
  expect(block.querySelector("strong mark")).not.toBeNull();
  expect(block.querySelector("em mark")).not.toBeNull();
  expect(block.querySelector("[data-atom] mark, mark [data-atom]")).toBeNull();
  expect(block.querySelector('[data-atom="footnote"] a')?.getAttribute("href")).toBe("#fn-1");
  block.scrollIntoView = vi.fn();
  expect(selectInBlock(document.body, nodeId, 8, 13)).toBe(true);
  expect(window.getSelection()?.toString()).toBe("drugi");
  const range = selectedRange(document.body, window.getSelection())!;
  const anchor = anchorForSelection(doc, range.nodeId, range.start, range.end);
  expect(anchor?.quote).toBe("drugi");
  expect(placeAnchor(doc, anchor)).toEqual({ nodeId, start: 8, end: 13 });
  const onlyLabel = document.createRange();
  onlyLabel.selectNodeContents(block.querySelector("[data-atom]")!);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(onlyLabel);
  const empty = selectedRange(document.body, window.getSelection())!;
  expect(anchorForSelection(doc, empty.nodeId, empty.start, empty.end)).toBeNull();
});
