// @vitest-environment jsdom
// EF-191: the checklist shows on a practice assignment only, ticks by the document and goes when all is done.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import FirstSteps from "./FirstSteps";

const api = vi.fn();
vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), createApi: () => api }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => { act(() => root?.unmount()); editor?.destroy(); document.body.innerHTML = ""; root = null; editor = null; });

const text = (value: string) => [{ type: "text", text: value }];
async function open(isPractice: boolean) {
  api.mockResolvedValue({ ok: true, status: 200, body: { courses: [{ assignments: [{ id: "rad-1", isPractice }] }] } });
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), content: { type: "doc", content: [
    { type: "heading", attrs: { level: 1 }, content: text("[Naslov rada]") },
    { type: "heading", attrs: { level: 2 }, content: text("Uvod") },
  ] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(FirstSteps, { assignmentId: "rad-1", editor: editor! })); });
}
const done = () => [...document.querySelectorAll("li[data-done]")].map((li) => li.textContent);

describe("FirstSteps", () => {
  it("does not show on a work that is not practice", async () => {
    await open(false);
    expect(document.querySelector("[data-first-steps]")).toBeNull();
  });
  it("ticks what the document holds; a hint in brackets is not a title", async () => {
    await open(true);
    expect(document.querySelectorAll("li")).toHaveLength(4);
    expect(done()).toEqual(["✓Dodajte poglavlje, gotovo"]);
  });
  it("goes away when every step is done", async () => {
    await open(true);
    await act(async () => {
      editor!.commands.setContent({ type: "doc", content: [
        { type: "heading", attrs: { level: 1 }, content: text("Ogledni naslov") },
        { type: "heading", attrs: { level: 2 }, content: text("Uvod") },
        { type: "paragraph", content: [...text("riječ ".repeat(50)), { type: "citation", attrs: { sourceId: "izvor-1" } }] },
      ] });
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    expect(document.querySelector("[data-first-steps]")).toBeNull();
  });
});
