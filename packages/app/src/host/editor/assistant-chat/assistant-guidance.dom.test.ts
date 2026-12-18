// @vitest-environment jsdom
// ED-OGL-5: the guidance of the Pomoćnik panel shows only what the work and the assignment support.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

import { PREGLED_VIEW_EVENT } from "../right/pregled-view";
import { AssistantHead } from "./AssistantHead";
import { AssistantGuidance } from "./AssistantGuidance";
import { guidanceHr as t } from "./guidance.messages.hr";

const notice = vi.hoisted(() => ({ text: "" }));
vi.mock("../assistant-rules/assistant-rules", async (importActual) => ({
  ...(await importActual<typeof import("../assistant-rules/assistant-rules")>()),
  useAssignmentNotice: () => (notice.text ? { kind: "available", view: { instructions: notice.text } } : null),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const doc = (...content: object[]) => ({ type: "doc", content });
const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; notice.text = ""; });

function render(node: Parameters<Root["render"]>[0]) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

const editorOf = (content: object) => new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content });

describe("AssistantHead", () => {
  it("shows the title without dots", () => {
    const text = render(h(AssistantHead)).textContent ?? "";
    expect(text).toContain("Pomoćnik");
    expect(text).not.toContain("·");
  });
});

describe("AssistantGuidance", () => {
  it("shows the teacher's instructions and the guidance rows, and a row opens its view", () => {
    notice.text = "Napiši esej o gradu.";
    const editor = editorOf(doc(heading("Uvod"), para("Grad je velik. Grad je star. Grad je lijep.")));
    const root = render(h(AssistantGuidance, { editor, assignmentId: "a-1" }));
    expect(root.textContent).toContain(t.instructions);
    expect(root.textContent).toContain("Napiši esej o gradu.");
    expect(root.textContent).toContain("Pišeš vlastitim riječima.");
    expect(root.querySelector("[data-entry=outline] svg")).not.toBeNull();
    expect(root.querySelector("[data-entry=outline]")).not.toBeNull();
    expect(root.textContent).not.toContain("·");
    const seen: unknown[] = [];
    document.addEventListener(PREGLED_VIEW_EVENT, (e) => seen.push((e as CustomEvent).detail), { once: true });
    act(() => (root.querySelector("[data-entry=outline]") as HTMLElement).click());
    expect(seen).toEqual(["nacrt"]);
    editor.destroy();
  });

  it("shows no instructions box and no rows for an empty work", () => {
    const editor = editorOf(doc({ type: "paragraph" }));
    const root = render(h(AssistantGuidance, { editor, assignmentId: "a-1" }));
    expect(root.textContent).not.toContain(t.instructions);
    expect(root.querySelector("[data-entry]")).toBeNull();
    editor.destroy();
  });
});
