// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { revisionZeroDocumentV4 } from "@/domain/document/revision-zero";
import { canonicalToTiptapV4, createEditorExtensionsV4, V4_CORE_EXTENSIONS } from "@/editor";
import { applyCover } from "../pages/cover-v4";
import { StudentMasthead } from "./StudentMasthead";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps the title in place and shows only the open work's saved cover details", () => {
  const host = document.createElement("article");
  const root = createRoot(host);
  const editor = new Editor({
    element: document.createElement("div"), extensions: createEditorExtensionsV4(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(revisionZeroDocumentV4()),
  });
  const show = (sheet?: Editor) => act(() => root.render(<StudentMasthead editor={sheet} title="Izmišljeni seminar" />));
  const line = () => host.querySelector("[data-work-cover]")?.textContent;
  const place = () => host.querySelector("[data-work-place]")?.textContent;
  try {
    show();
    const heading = host.querySelector(":scope > h1");
    expect(heading?.textContent).toBe("Izmišljeni seminar");
    expect(line()).toBeUndefined();
    show(editor);
    expect(line()).toBeUndefined();
    act(() => { applyCover(editor, { study: "Izmišljeni studij", place: "Split", date: "lipanj 2027." }); });
    expect(line()).toBe("Izmišljeni studij, lipanj 2027.");
    expect(place()).toBe("Split");
    expect(host.querySelector(":scope > h1")).toBe(heading);
    show();
    expect(line()).toBeUndefined();
    show(editor);
    expect(line()).toBe("Izmišljeni studij, lipanj 2027.");
    expect(place()).toBe("Split");
    act(() => { applyCover(editor, { study: "", place: "", date: "lipanj 2027." }); });
    expect(line()).toBe("lipanj 2027.");
    expect(place()).toBeUndefined();
    act(() => { applyCover(editor, { study: "", place: "", date: "" }); });
    expect(line()).toBeUndefined();
  } finally {
    act(() => root.unmount());
    editor.destroy();
  }
});
