// @vitest-environment jsdom
// ED-POB-07: the assignment's paragraphs reach a screen reader as paragraphs. The text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NoticeInstructions } from "./AssistantRules";

const instructions = "Opišite knjižnicu.\nNavedite dva izvora.\n\n \nPredajte do petka.";
vi.mock("./assistant-rules", async (importActual) => ({
  ...(await importActual<typeof import("./assistant-rules")>()),
  useAssignmentNotice: () => ({ kind: "available", view: { instructions } }),
}));
vi.mock("../../student/submission/declaration/DeclarationDialog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; });

describe("NoticeInstructions", () => {
  it("gives every paragraph its own element and keeps the lines within one", () => {
    const host = document.createElement("div");
    root = createRoot(host);
    act(() => root!.render(h(NoticeInstructions, { assignmentId: "a-1" })));
    expect([...host.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["Opišite knjižnicu.\nNavedite dva izvora.", "Predajte do petka."]);
  });
});
