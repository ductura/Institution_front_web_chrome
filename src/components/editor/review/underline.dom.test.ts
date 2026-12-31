// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import type { Finding } from "./checks";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { underlineKey, underlinesFor, useClickedFinding, useUnderlines } from "./underline";

let editor: Editor;
const make = (content: string) => (editor = new Editor({ extensions: createEditorExtensionsV2(), content }));
const finding = (patch: Partial<Finding>): Finding => ({
  id: "hole:0", key: "hole", kind: "hole", severity: "warn", block: 0, blockId: null, pos: 0, chapter: null,
  excerpt: "Primjer [?].", offset: 8, note: "[?]", ...patch,
} as Finding);
const words = (findings: Finding[]) => underlinesFor(editor.state.doc, findings).find()
  .map((d) => editor.state.doc.textBetween(d.from, d.to));

afterEach(() => editor.destroy());

describe("underlinesFor", () => {
  it("underlines exactly the matched words", () => {
    make("<p>Primjer [?].</p>");
    expect(words([finding({})])).toEqual(["[?]"]);
  });
  it("draws nothing without an exact place or when the text no longer matches", () => {
    make("<p>Primjer [?].</p>");
    expect(words([finding({ offset: undefined }), finding({ offset: 2 }), finding({ note: "drugo" })])).toEqual([]);
  });
  it("ignores a position outside the document and a block that holds no text", () => {
    make("<p>Primjer [?].</p>");
    expect(words([finding({ pos: 9999 }), finding({ blockId: "nema" })])).toEqual([]);
    editor.destroy();
    make("<hr>");
    expect(words([finding({ offset: 0 })])).toEqual([]);
  });
});

describe("useUnderlines", () => {
  const renderHook = (use: () => void) => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const Probe = () => { use(); return null; };
    const root = createRoot(document.createElement("div"));
    act(() => root.render(createElement(Probe)));
    return { unmount: () => act(() => root.unmount()) };
  };
  const drawn = () => underlineKey.getState(editor.state)?.find().length ?? 0;
  it("keeps the underline after the list closes and drops it when its words change", () => {
    make("<p>Primjer [?].</p>");
    const list = renderHook(() => useUnderlines(editor, [finding({})], {}));
    list.unmount();
    expect(drawn()).toBe(1);
    editor.commands.insertContentAt(1, "Novi ");
    expect(drawn()).toBe(1);
    editor.commands.insertContentAt(editor.state.doc.textContent.indexOf("?") + 1, "!");
    expect(drawn()).toBe(0);
  });
  it("draws nothing before the checks have answered", () => {
    make("<p>Primjer [?].</p>");
    renderHook(() => useUnderlines(editor, [finding({})], undefined));
    expect(drawn()).toBe(0);
  });
});

describe("a click on an underline", () => {
  const card = (id: string) => {
    const list = document.createElement("ul");
    const item = document.createElement("li");
    item.tabIndex = -1;
    item.dataset.findingId = id;
    list.append(item);
    document.body.append(list);
    return { list, item };
  };
  const click = (target: Element) => {
    const plugin = underlineKey.get(editor.state)!;
    const event = new MouseEvent("click");
    Object.defineProperty(event, "target", { value: target });
    return plugin.props.handleClick!.call(plugin, editor.view, 1, event);
  };

  it("opens the list and focuses the card of that finding", () => {
    make("<p>Primjer [?].</p>");
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const open = vi.fn();
    const { list, item } = card("hole:0");
    const Probe = () => {
      useUnderlines(editor, [finding({})], {}, open);
      useClickedFinding({ current: list }, [finding({})]);
      return null;
    };
    const root = createRoot(document.createElement("div"));
    act(() => root.render(createElement(Probe)));
    vi.useFakeTimers();
    act(() => void click(editor.view.dom.querySelector("[data-finding-id]")!));
    expect(open).not.toHaveBeenCalled();
    act(() => void vi.runAllTimers());
    vi.useRealTimers();
    expect(open).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(item);
    act(() => root.unmount());
    list.remove();
  });
  it("does nothing on a click outside the underlines", () => {
    make("<p>Primjer [?].</p>");
    const open = vi.fn();
    const Probe = () => { useUnderlines(editor, [finding({})], {}, open); return null; };
    const root = createRoot(document.createElement("div"));
    act(() => root.render(createElement(Probe)));
    expect(click(editor.view.dom)).toBe(false);
    expect(open).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
