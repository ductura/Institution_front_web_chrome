// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { SectionPreview } from "./SectionPreview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("local section preview", () => {
  let editor: Editor;
  let root: Root;
  afterEach(() => {
    act(() => root.unmount());
    editor.destroy();
    document.body.replaceChildren();
  });

  function toggle(open: boolean) {
    act(() => {
      const details = document.querySelector("details")!;
      details.open = open;
      details.dispatchEvent(new Event("toggle"));
    });
  }

  function mount(titles: string[]) {
    editor = new Editor({
      extensions: createEditorExtensionsV4(),
      enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: { type: "doc", content: titles.map((text, i) => ({
        type: "heading", attrs: { level: 2, nodeId: `00000000-0000-4000-8000-00000000000${i}` },
        content: [{ type: "text", text }],
      })) },
    });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    act(() => root.render(h(SectionPreview, { editor })));
    expect(document.querySelector("input,select")).toBeNull();
    toggle(true);
  }

  function type(input: HTMLInputElement, text: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("uses stable IDs for identically named headings without writing to the editor", () => {
    mount(["Analiza", "Analiza"]);
    const state = editor.state;
    const select = document.querySelector("select")!;
    expect(select.options[0]!.value).not.toEqual(select.options[1]!.value);
    const header = document.querySelectorAll("input")[0]!;
    const footer = document.querySelectorAll("input")[1]!;
    type(header, "Rad");
    type(footer, "Autor");
    act(() => {
      select.selectedIndex = 1;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const sample = document.querySelector("figure")!;
    expect(sample.querySelector("b")?.textContent).toBe("2");
    expect(header.value).toBe("Rad");
    expect(footer.value).toBe("Autor");
    type(header, "<b>Primjer</b>");
    type(footer, "");
    expect(sample.querySelector("span")?.textContent).toBe("<b>Primjer</b>");
    act(() => document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    expect(sample.querySelector("b")?.textContent).toBe("1");
    act(() => document.querySelector("button")!.click());
    expect(sample.querySelector("b")?.textContent).toBe("2");
    expect(footer.value).toBe("Autor");
    toggle(false);
    expect(document.querySelector("input,select")).toBeNull();
    toggle(true);
    expect(document.querySelector("input")?.value).toBe("Rad");
    act(() => root.render(null));
    act(() => root.render(h(SectionPreview, { editor })));
    expect(document.querySelector("input,select")).toBeNull();
    toggle(true);
    expect(document.querySelector("input")?.value).toBe("");
    expect(editor.state).toBe(state);
  });

  it("does not offer an invented section for a work without headings", () => {
    mount([]);
    expect(document.body.textContent).toContain("Samo lokalni primjer");
    expect(document.querySelector("input,select")).toBeNull();
  });
});
