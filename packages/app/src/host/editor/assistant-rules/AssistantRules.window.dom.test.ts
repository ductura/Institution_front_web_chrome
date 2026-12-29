// @vitest-environment jsdom
// ED-OGL-5: the rules are one sample row in the Pomoćnik panel and open as a window, not expanded in the panel.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantRules } from "./AssistantRules";
import { assistantRulesHr as t } from "./messages.hr";

vi.mock("./assistant-rules", async (importActual) => ({
  ...(await importActual<typeof import("./assistant-rules")>()),
  useAssignmentNotice: () => ({ kind: "available", view: { aiPolicy: "partially_allowed", aiPurposes: ["translation"] } }),
}));
vi.mock("../../student/submission/declaration/DeclarationDialog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("AssistantRules in the panel", () => {
  it("shows one row and opens the rules in a window", () => {
    HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(h(AssistantRules, { assignmentId: "a-1", base: "" })));
    const row = host.querySelector<HTMLButtonElement>("[data-entry=assistant-rules]")!;
    expect(row.textContent).toContain(t.title);
    expect(document.querySelector("[data-assistant-rules]")).toBeNull();
    act(() => row.click());
    expect(document.querySelector("dialog [data-assistant-rules]")).not.toBeNull();
    expect(document.body.textContent).not.toContain("·");
    const example = document.querySelector("dialog [data-statement-example]")!;
    expect(example.textContent).toContain(t.exampleTitle);
    expect(example.textContent).toContain(t.exampleUses.translation);
    expect(example.textContent).not.toContain(t.exampleUses.formatting);
    expect(example.querySelector("input, textarea, button, a, [contenteditable]")).toBeNull();
  });
});
