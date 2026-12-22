// @vitest-environment jsdom
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import LiveShell from "./LiveShell";

vi.mock("../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("./StudioWorkspace", () => ({ default: () => null }));
vi.mock("../../editor/shell/ShellView", () => ({ ShellView: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/editor/layout-prefs/LeftPanel", () => ({ LeftPanel: () => null }));
vi.mock("../../editor/toolbar/EditorToolbarHost", () => ({ EditorToolbarHost: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rect = (top: number) => ({ top, bottom: top + 20, height: 20, left: 0, right: 600, width: 600, x: 0, y: top, toJSON() {} });
let root: Root;
beforeEach(() => {
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
  // jsdom has no layout: every drawn paragraph gets one line, the second paragraph 100 px lower.
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([rect(0)] as unknown as DOMRectList);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rect(this.getAttribute("data-node-id") === "b" ? 100 : 0);
  });
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  Reflect.deleteProperty(Range.prototype, "getClientRects");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const at = (number: number, nodeId: string | null, state = "open", pending = false) => ({
  pending, range: nodeId ? { nodeId, start: 0, end: 3 } : null,
  thread: { id: `t${number}`, number, state, revision: 1, anchor: nodeId ? { nodeId, quote: "Rad" } : null, comments: [] },
}) as unknown as PlacedThread;

const frame = () => act(async () => { await new Promise<number>((resolve) => requestAnimationFrame(resolve)); });

async function mount(placed: readonly PlacedThread[]) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const onThread = vi.fn();
  act(() => root.render(h(LiveShell, {
    documentId: "test", facts: { studentName: null, assignmentId: "test", state: "nije_predano",
      previousId: null, nextId: null, receipt: null },
    context: null, outline: [], workHref: "/test", details: null, banners: null, aside: null, below: null, status: null, timeline: null,
    children: h("div", null, h("p", { "data-node-id": "a" }, "Rad jedan"), h("p", { "data-node-id": "b" }, "Rad dva")),
    comments: h("section", { "data-studio-comments": "", ref: (node: HTMLElement | null) => {
      node?.addEventListener("studio-thread", (event) => onThread((event as CustomEvent).detail));
    } }, h("article", { "data-thread-number": 2, "data-active": "true" })),
    placed,
  })));
  await frame();
  return onThread;
}
const pins = () => [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Brojevi komentara"] button')];

it("numbers each commented paragraph of the draft and opens the card with that number", async () => {
  const onThread = await mount([at(2, "b"), at(1, "a"), at(3, "a", "answered")]);
  expect(pins().map((pin) => [pin.textContent, pin.style.top])).toEqual([["1", "16px"], ["3", "48px"], ["2", "116px"]]);
  expect(pins().filter((pin) => pin.getAttribute("aria-current")).map((pin) => pin.textContent)).toEqual(["2"]);
  act(() => pins()[2]!.click());
  await frame();
  expect(onThread).toHaveBeenCalledWith(2);
});

it("leaves out resolved, unsent and unplaced threads, and hides the numbers in the student preview", async () => {
  await mount([at(1, "a", "resolved"), at(2, "a", "open", true), at(3, null), at(4, "missing"), at(5, "b")]);
  expect(pins().map((pin) => pin.textContent)).toEqual(["5"]);
  act(() => document.querySelector<HTMLButtonElement>("[data-student-switch]")!.click());
  expect(pins()).toEqual([]);
});
