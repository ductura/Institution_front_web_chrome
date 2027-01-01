// @vitest-environment jsdom
// ED-OGL-5: the guidance of the Pomoćnik panel shows only what the work and the assignment support.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

import { wantedOglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";
import { AssistantHead } from "./AssistantHead";
import { AssistantGuidance } from "./AssistantGuidance";
import { guidanceHr as t, practiceHr as practice } from "./guidance.messages.hr";

import { preloadLazyParts } from "../../lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

// jsdom has no modal dialogs; the defence window opens with showModal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const notice = vi.hoisted(() => ({ text: "", view: {} as Record<string, unknown> }));
vi.mock("../assistant-rules/assistant-rules", async (importActual) => ({
  ...(await importActual<typeof import("../assistant-rules/assistant-rules")>()),
  useAssignmentNotice: () => (notice.text ? { kind: "available", view: { instructions: notice.text, ...notice.view } } : null),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const doc = (...content: object[]) => ({ type: "doc", content });
const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; notice.text = ""; notice.view = {}; });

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

describe("EF-36 counterexample exercise", () => {
  const allowed = { assignmentId: "a-1", aiPolicy: "partially_allowed", aiPurposes: ["literature_search"] };
  const entry = "[data-entry=counterexample]";
  const panel = h(AssistantGuidance, { editor: null, assignmentId: "a-1" });

  it.each([
    { aiPolicy: "prohibited" }, { aiPolicy: "unknown" }, { assignmentId: "another" },
    { aiPurposes: [] }, { aiPurposes: ["transcription"] }, { aiPurposes: ["unknown"] }, { aiSummaryOnly: true },
  ])("requires permission on this assignment %j", (overrides) => {
    notice.text = "Upute";
    notice.view = { ...allowed, ...overrides };
    expect(render(panel).querySelector(entry)).toBeNull();
  });

  it("discards the open attempt when permission disappears", () => {
    notice.text = "Upute";
    notice.view = { ...allowed, aiPolicy: "encouraged" };
    const host = render(panel);
    act(() => host.querySelector<HTMLElement>(entry)!.click());
    expect(host.querySelector("dialog")).toBeTruthy();
    notice.view = { ...allowed, aiPolicy: "prohibited" };
    act(() => root!.render(h(AssistantGuidance, { editor: null, assignmentId: "a-1" })));
    expect(host.querySelector("dialog")).toBeNull();
    expect(host.querySelector(entry)).toBeNull();
  });

  it("requires three repairs, explains a counterexample and leaves the work untouched", () => {
    notice.text = "Upute";
    notice.view = allowed;
    const editor = editorOf(doc(para("Privatni tekst.")));
    const before = editor.getJSON();
    const host = render(h(AssistantGuidance, { editor, assignmentId: "a-1" }));
    act(() => host.querySelector<HTMLElement>(entry)!.click());
    const dialog = host.querySelector("dialog")!;
    const click = (label: string) => act(() => Array.from(dialog.querySelectorAll("button")).find(b => b.textContent === label)!.click());
    expect(dialog.textContent).not.toContain("Privatni tekst.");
    click(practice.sentences[0][0]);
    expect(dialog.textContent).toContain(practice.retry);
    for (const [index, step] of practice.steps.entries()) {
      expect(dialog.textContent).toContain(step.question);
      expect(dialog.textContent).not.toContain(step.repair);
      click(index === 2 ? practice.hint : practice.sentences[step.target][0]);
      expect(dialog.textContent).toContain(step.why);
      const wrong = step.choices[step.answer === 0 ? 1 : 0];
      click(wrong[0]);
      expect(dialog.textContent).toContain(wrong[1]);
      const next = index === 2 ? practice.finish : practice.next;
      expect(dialog.textContent).not.toContain(next);
      click(step.choices[step.answer][0]);
      click(next);
      expect(dialog.textContent).toContain(step.repair);
    }
    expect(dialog.textContent).toContain(practice.done);
    click(practice.repeat);
    expect(dialog.textContent).toContain(practice.steps[0].question);
    expect(editor.getJSON()).toEqual(before);
    editor.destroy();
  });
});
