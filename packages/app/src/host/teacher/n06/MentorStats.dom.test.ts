// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { LiveTextDocument } from "@/components/teacher/comment-place";
import type { NodeId } from "@/domain/document";
import { MentorStats } from "./MentorStats";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = (value: string) => value as NodeId;
const text = (value: string) => ({ type: "text" as const, text: value, marks: [] });
const heading = (key: string) => ({ id: id(key), type: "heading" as const, level: 1 as const, children: [text("Primjer")] });
const paragraph = (key: string, value: string) => ({ id: id(key), type: "paragraph" as const, children: [text(value)] });

function view() {
  const element = document.createElement("div");
  const root = createRoot(element);
  const jump = vi.fn(), onRules = vi.fn();
  const render = (doc: LiveTextDocument | null) => act(() => root.render(h(MentorStats, { doc, jump, onRules })));
  const close = () => act(() => root.unmount());
  return { element, render, jump, onRules, close };
}

it("counts the box only once, keeps footnotes out of the character count and jumps by id", () => {
  const { element, render, jump, onRules, close } = view();
  render({ schemaVersion: 5, sources: [], nodes: [
    paragraph("p", "Prije"), heading("a"),
    { type: "box", kind: "example", id: id("box"), children: [
      paragraph("one", "dobro-poznat"), paragraph("two", "o’Neill"),
    ] },
    heading("b"),
    { type: "paragraph", id: id("foot"), children: [text("ri"), text("ječ"), { type: "footnote", text: "dvije riječi" }] },
    { type: "table", id: id("grid"), rows: [["A", "B"]], header: false, stripes: false, landscape: false },
  ] });
  expect(element.querySelector("b")?.textContent).toBe("8 riječi");
  expect(element.textContent).toContain(`${"Prijedobro-poznato’NeillriječAB".length} znakova`);
  const buttons = [...element.querySelectorAll("button")];
  expect(buttons.map(b => b.textContent)).toEqual(["Primjer2 riječi", "Primjer5 riječi", "Zahtjevi rada"]);
  buttons[1]!.click();
  expect(jump).toHaveBeenCalledWith("b");
  buttons[2]!.click();
  expect(onRules).toHaveBeenCalledOnce();
  close();
});

it("recomputes time and pages on revisions and clears the previous document while pending", () => {
  const { element, render, close } = view();
  render({ schemaVersion: 1, nodes: [heading("a"), paragraph("p", "riječ ".repeat(421))] });
  expect(element.textContent).toContain("oko 3 min čitanja · oko 2 str.");
  render(null);
  expect(element.querySelector('[role="status"]')).not.toBeNull();
  expect(element.textContent).not.toContain("421");
  expect(element.textContent).not.toContain("Primjer");
  render({ schemaVersion: 1, nodes: [] });
  expect(element.textContent).toContain("0 riječi");
  close();
});
