// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import LiveText from "@/components/teacher/LiveText";
import { anchorForSelection, placeAnchor } from "@/components/teacher/comment-place";
import { selectedRange, selectInBlock } from "@/components/teacher/selection";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { FIXTURE_V4, nid } from "../../../../../../editor-core/src/document/document/fixture-v4";
import type { CanonicalDocumentV4 } from "../../../../../../editor-core/src/document/document/schema";
import V4Blocks from "./V4Blocks";
import { studioIndex } from "../../n06/studio-index";

const paragraphId = nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000022");
const run = (text: string) => ({ type: "text" as const, text, marks: [] });
const documentV4: CanonicalDocumentV4 = { ...FIXTURE_V4, nodes: [
  { type: "orderedItem", id: paragraphId, children: [run("A 😀 "), { type: "inlineFormula", tex: "x^2" }, run("važan kraj")] },
  ...FIXTURE_V4.nodes,
] };

afterEach(() => { document.body.innerHTML = ""; });

describe("submitted v4 live text and comment positions", () => {
  it("renders the verified state with rich blocks and round-trips text offsets without list or formula labels", () => {
    const hash = "0".repeat(64);
    const markup = renderToStaticMarkup(createElement(LiveText, {
      view: { document: documentV4, hash, submitted: true, connection: "live", empty: false },
      marks: [{ nodeId: paragraphId, start: 5, end: 10 }],
      renderV4: (doc, marks) => createElement(V4Blocks, { document: doc, marks }),
    }));
    document.body.innerHTML = markup;
    const root = document.querySelector<HTMLElement>("[role=document]")!;
    const item = root.querySelector<HTMLElement>(`[data-node-id="${paragraphId}"]`)!;
    expect(document.querySelector("[role=status]")?.textContent).toBe(messagesHr.liveView.submitted);
    expect(item.querySelector("mark")?.textContent).toBe("važan");
    expect(item.querySelector("[data-atom=list-label]")?.textContent).toContain("1.");
    expect(item.querySelector("[data-atom=inlineFormula] math")).not.toBeNull();
    expect(root.querySelector("table")).not.toBeNull();
    const items = studioIndex(root, new Set(documentV4.nodes.filter(n => n.type === "heading").map(n => n.id)));
    expect(items.map(i => i.kind)).toEqual(["formula", "table", "figure"]);
    expect(items.map(i => i.caption)).toEqual([
      documentV4.nodes.find(n => n.type === "formula")!.tex, "Kućno kompostiranje po gradovima", "Kompostište u dvorištu",
    ]);
    for (const item of items) {
      expect(root.querySelector(`[data-node-id="${item.id}"]`)).toBeNull();
      expect(root.querySelector(`[data-studio-item="${item.id}"]`)).not.toBeNull();
    }
    expect(JSON.stringify(items)).not.toContain("Sintetični Grad");
    expect(JSON.stringify(items)).not.toContain("ffffffff-ffff");
    expect(root.querySelector("[data-image]")).not.toBeNull();
    const start = item.childNodes[1]!;
    const end = item.querySelector("mark")!.firstChild!;
    const range = document.createRange();
    range.setStart(start, 2);
    range.setEnd(end, 5);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const position = selectedRange(root, selection);
    expect(position).toEqual({ nodeId: paragraphId, start: 2, end: 10 });
    const anchor = anchorForSelection(documentV4, paragraphId, position!.start, position!.end);
    expect(anchor?.quote).toBe("😀 važan");
    expect(placeAnchor(documentV4, anchor)).toEqual(position);
  });

  it("uses the nested paragraph IDs and excludes code line numbers from its text", () => {
    document.body.innerHTML = renderToStaticMarkup(createElement(V4Blocks, { document: documentV4 }));
    const id = (n: number) => nid("aaaaaaaa-aaaa-4aaa-8aaa-" + String(n).padStart(12, "0"));
    const nested = anchorForSelection(documentV4, id(6), 0, 5);
    expect(nested?.quote).toBe("Svaki");
    expect(document.querySelector(`aside p[data-node-id="${id(6)}"]`)?.textContent).toContain(nested!.quote);
    const code = document.querySelector<HTMLElement>(`pre[data-node-id="${id(4)}"]`)!;
    const source = FIXTURE_V4.nodes.find((node) => node.type === "codeBlock")!.children[0]!.text;
    const anchor = anchorForSelection(documentV4, id(4), 0, source.length);
    expect(anchor?.quote).toBe(source);
    code.scrollIntoView = () => {};
    expect(selectInBlock(document.body, id(4), 0, source.length)).toBe(true);
    expect(selectedRange(document.body, window.getSelection())).toEqual(placeAnchor(documentV4, anchor));
  });
});
