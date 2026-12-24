// @vitest-environment jsdom
// ED-STUD-OBAVIJEST-OZNAKE: the places left for later are counted in Provjera, whose row leads through them in the text.
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { jumpToNextHole } from "../right/jump";
import { ProvjeraHome } from "../right/ProvjeraHome";
import { holePositions, nextHole, placesWord } from "./holes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

let editor: Editor | null = null;
afterEach(() => { editor?.destroy(); editor = null; document.body.innerHTML = ""; });

function open(...texts: string[]): Editor {
  const element = document.createElement("div");
  document.body.append(element);
  editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) } });
  return editor;
}
const selected = (e: Editor) => e.state.doc.textBetween(e.state.selection.from, e.state.selection.to);

describe("the places left for later", () => {
  it("goes from one to the next and round again, each selected whole", () => {
    const e = open("Uvod [?] i drugo [izvor] te [ostalo].", "Zatim [?].");
    e.commands.setTextSelection(1);
    const [a, b, c] = holePositions(e.state.doc);
    const visited = [1, 2, 3, 4].map(() => { expect(jumpToNextHole(e)).toBe(true); return [e.state.selection.from, selected(e)]; });
    expect(visited).toEqual([[a, "[?]"], [b, "[izvor]"], [c, "[?]"], [a, "[?]"]]);
  });

  it("leads nowhere once none is left", () => {
    const e = open("Sve riješeno.");
    expect(nextHole(e.state.doc, 0)).toBeNull();
    expect(jumpToNextHole(e)).toBe(false);
  });

  it("says mjesto for one", () => {
    expect([1, 5, 11, 21].map(placesWord)).toEqual(["mjesto", "mjesta", "mjesta", "mjesto"]);
  });

  it.each([["Uvod [?] i [izvor].", "2 mjesta čekaju dopunu, idi na sljedeće", 1, 0], ["Sve riješeno.", "Nema oznake za dopunu.", 0, 1]] as const)(
    "the row of Provjera for „%s”", (text, hint, jumps, opens) => {
      const { doc } = open(text).state;
      const onNextHole = vi.fn(), onOpen = vi.fn();
      const host = document.createElement("div");
      const root = createRoot(host);
      act(() => root.render(createElement(ProvjeraHome, { doc: readReviewDoc(doc), pmDoc: doc, wordRange: null, restMs: 0, onOpen, onNextHole })));
      const row = host.querySelector<HTMLElement>('[data-provjera-row="praznine"]')!;
      expect(row.textContent).toContain(hint);
      act(() => (row.closest("button") ?? row.querySelector("button") ?? row).click());
      expect([onNextHole.mock.calls.length, onOpen.mock.calls.length]).toEqual([jumps, opens]);
      act(() => root.unmount());
    });
});
