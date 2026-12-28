// @vitest-environment jsdom
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, onTestFinished } from "vitest";

import { replayBlocks } from "@/components/replay/replay-view";
import { canonicalToTiptapV4 } from "@/editor/interop-v4";
import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import { Text } from "./Stage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = "00000000-0000-4000-8000-000000000033";
const imported = "Crvene jabuke dozrijevaju u rujnu.";
const more = " Ubrali smo ih dvadeset.";
const paragraph = (marked: boolean) => replayBlocks(canonicalToTiptapV4({
  schemaVersion: 4, sources: [], nodes: [{ id, type: "paragraph", children: [
    { type: "text", text: imported, marks: marked ? ["bold", "imported"] : ["bold"] },
    { type: "text", text: more, marks: [] },
  ] }],
} as never))!;

function sheet() {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  onTestFinished(() => { act(() => root.unmount()); host.remove(); });
  const draw = (props: Partial<ComponentProps<typeof Text>> = {}) =>
    act(() => root.render(h(Text, { nodes: paragraph(true), sources: [], ...props })));
  return { host, draw, root };
}

it("limits the import boundary to marked text, retaining formatting, the later edit and the text used for selection", () => {
  const { host, draw } = sheet();
  draw({ edits: new Map([[id, { start: imported.length, inserted: more, removed: "" }]]) });
  const range = host.querySelector("[data-imported]");
  expect(range?.textContent).toBe(imported);
  expect(range?.getAttribute("aria-label")).toBe("Uvezeno");
  expect(host.querySelector("strong")?.textContent).toBe(imported);
  expect(host.querySelector("ins")?.textContent).toBe(more);
  expect(host.querySelector("[data-caption]")?.textContent).toContain("prije uvoza");
  expect(host.querySelector("[data-node-id]")?.textContent).toBe(imported + more);
  draw({ nodes: paragraph(false) });
  expect(host.querySelector("[data-imported], [data-caption]")).toBeNull();
});

it("does not extend the boundary to a deleted piece or to omitted paragraphs", () => {
  const { host, draw } = sheet();
  draw({ edits: new Map([[id, { start: 0, removed: "Stari tekst", inserted: imported }]]) });
  expect(host.querySelector("del")?.textContent).toBe("Stari tekst");
  expect(host.querySelector("[data-imported]")?.textContent).toBe(imported);
  expect(host.querySelector("del [data-imported], [data-imported] del")).toBeNull();
  draw({ omitted: new Set([id]) });
  expect(host.querySelector("[data-imported], [data-caption]")).toBeNull();
});

it("leaves comparisons, hypothetical views and ordinary work sheets alone", () => {
  const { host, draw, root } = sheet();
  draw({ whole: true, caption: "Verzija" });
  expect(host.querySelector("[data-caption]")?.textContent).toBe("Verzija");
  expect(host.querySelector("[data-imported]")).toBeNull();
  draw({ highlights: new Map() });
  expect(host.querySelector("[data-imported], [data-caption]")).toBeNull();
  act(() => root.render(h(PaperSheet, { label: "Rad", nodes: paragraph(true), sources: [] })));
  expect(host.querySelector("[data-imported], [data-caption]")).toBeNull();
});
