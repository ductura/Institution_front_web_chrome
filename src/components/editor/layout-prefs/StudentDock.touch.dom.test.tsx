// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createEditorExtensionsV2 } from "@/editor";
import { StudentDock } from "./StudentDock";

const local = vi.hoisted(() => ({ editor: null as Editor | null }));
vi.mock("../LocalDocument", () => ({ useLocalEditorIfAny: () => local.editor }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each([
  { points: 0, pointer: "coarse", typing: true },
  { points: 0, pointer: "fine", typing: false },
  { points: 0, pointer: "unknown", typing: false },
  { points: 1, pointer: "fine", typing: true },
  { points: 1, pointer: "unknown", typing: true },
])("shows typing tools = $typing on focus for $points touch points and $pointer pointer", ({ points, pointer, typing }) => {
  const host = document.createElement("div");
  const surface = document.createElement("div");
  const tools = document.createElement("div");
  tools.setAttribute("data-student-tools", "");
  document.body.append(host, surface, tools);
  const root = createRoot(host);
  const editor = local.editor = new Editor({
    element: surface, extensions: createEditorExtensionsV2(),
    content: { type: "doc", content: [{ type: "paragraph" }] },
  });
  const dismiss = () => host.querySelector<HTMLButtonElement>('button[aria-label="Spusti tipkovnicu"]');
  try {
    Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: points });
    vi.stubGlobal("matchMedia", pointer === "unknown" ? undefined :
      (query: string) => ({ matches: query === "(pointer: " + pointer + ")" }));
    act(() => root.render(<StudentDock active="write" shown={["comments"]} onPick={() => {}} />));
    expect(dismiss()).toBeNull();
    act(() => editor.view.dom.focus());
    expect(document.activeElement).toBe(editor.view.dom);
    expect(Boolean(dismiss())).toBe(typing);
    if (typing) {
      act(() => dismiss()!.click());
      expect(document.activeElement).not.toBe(editor.view.dom);
      expect(dismiss()).toBeNull();
    }
    expect(host.querySelector('[data-dock="mentor"]')).not.toBeNull();
  } finally {
    act(() => root.unmount());
    editor.destroy();
    local.editor = null;
    host.remove();
    surface.remove();
    tools.remove();
    Reflect.deleteProperty(navigator, "maxTouchPoints");
    vi.unstubAllGlobals();
  }
});
