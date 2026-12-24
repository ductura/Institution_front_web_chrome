// @vitest-environment jsdom
// ED-OGL-5: the guidance of the Pomoćnik panel shows only what the work and the assignment support.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

import { wantedOglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";
import { AssistantHead } from "./AssistantHead";
import { AssistantGuidance } from "./AssistantGuidance";
import { guidanceHr as t } from "./guidance.messages.hr";

// jsdom has no modal dialogs; the defence window opens with showModal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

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
    expect(root.textContent).not.toContain("·");
    const order = [...root.querySelectorAll("[data-entry]")].map((e) => e.getAttribute("data-entry"));
    expect(order).toEqual(["outline", "seams", "terms", "shape", "readAloud", "helpWriting", "holes", "notes", "defense", "timer"]);
    act(() => (root.querySelector("[data-entry=seams]") as HTMLElement).click());
    expect(wantedOglView()).toBe("seams");
    act(() => (root.querySelector("[data-entry=helpWriting]") as HTMLElement).click());
    expect(wantedOglView()).toBe("helpWriting");
    editor.destroy();
  });

  it("shows the ten rows also for an empty work, without an instructions box", () => {
    const editor = editorOf(doc({ type: "paragraph" }));
    const root = render(h(AssistantGuidance, { editor, assignmentId: "a-1" }));
    expect(root.textContent).not.toContain(t.instructions);
    expect(root.querySelectorAll("[data-entry]").length).toBe(10);
    editor.destroy();
  });

  it("opens the defence preparation with a question for each heading", () => {
    const editor = editorOf(doc(heading("Uvod"), para("Tekst.")));
    const root = render(h(AssistantGuidance, { editor, assignmentId: "a-1" }));
    act(() => (root.querySelector("[data-entry=defense]") as HTMLElement).click());
    const text = document.body.textContent ?? "";
    expect(text).toContain("Objasni vlastitim riječima");
    expect(text).toContain("Koji problem istražuješ");
    expect(document.querySelectorAll("[data-entry^='go:'] svg")).toHaveLength(2);
    editor.destroy();
  });
});
