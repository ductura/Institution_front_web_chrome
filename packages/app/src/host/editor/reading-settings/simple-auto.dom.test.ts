// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { followSimpleView, setSimpleView, SIMPLE_VIEW_KEY, simpleView } from "./simple-view";

let close: (() => void) | undefined;
afterEach(() => {
  close?.();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

function mount() {
  let now = 0;
  let frame: FrameRequestCallback | undefined;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => { frame = fn; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => { frame = undefined; });
  const editor = document.body.appendChild(document.createElement("div"));
  editor.className = "ProseMirror";
  editor.contentEditable = "true";
  editor.setAttribute("contenteditable", "true");
  close = followSimpleView(document.documentElement);
  const input = (target: HTMLElement = editor) => target.dispatchEvent(new Event("input", { bubbles: true }));
  const tick = (delay: number) => {
    now += delay;
    const run = frame;
    frame = undefined;
    run?.(now);
    now += 500;
  };
  return { input, tick, pending: () => !!frame };
}

it("only simplifies this visit after repeated slow input, with no persistent profile change", () => {
  const { input, tick, pending } = mount();
  input(document.body);
  expect(pending()).toBe(false);
  input(); tick(150);
  input(); tick(16);
  input(); tick(150);
  input(); tick(150);
  expect(simpleView()).toBe(false);
  input(); tick(150);
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(true);
  expect(localStorage.getItem(SIMPLE_VIEW_KEY)).toBeNull();
  setSimpleView(false);
  for (let i = 0; i < 4; i++) { input(); tick(150); }
  expect(simpleView()).toBe(false);
  expect(pending()).toBe(false);
});

it("discards samples across tab changes and cancels outstanding work on teardown", () => {
  const { input, tick, pending } = mount();
  input(); tick(150);
  input(); tick(150);
  input();
  expect(pending()).toBe(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(pending()).toBe(false);
  input(); tick(150);
  expect(simpleView()).toBe(false);
  input();
  close?.();
  close = undefined;
  expect(pending()).toBe(false);
  expect(simpleView()).toBe(false);
});

it("does not turn a temporary slowdown into a saved preference for the next editor", () => {
  const { input, tick, pending } = mount();
  for (let i = 0; i < 3; i++) { input(); tick(150); }
  expect(simpleView()).toBe(true);
  input();
  expect(pending()).toBe(false);
  close?.();
  close = undefined;
  expect(simpleView()).toBe(false);
  expect(localStorage.getItem(SIMPLE_VIEW_KEY)).toBeNull();
});

it("reads the current device choice for the next work after a temporary slowdown", () => {
  const { input, tick } = mount();
  for (let i = 0; i < 3; i++) { input(); tick(150); }
  expect(simpleView()).toBe(true);
  close?.();
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(false);

  // The student changed the device setting in a different tab between works.
  localStorage.setItem(SIMPLE_VIEW_KEY, "1");
  close = followSimpleView(document.documentElement);
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(true);
  close?.();
  localStorage.removeItem(SIMPLE_VIEW_KEY);
  close = followSimpleView(document.documentElement);
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(false);
});

it("keeps a manual choice across works if the browser refuses to save it", () => {
  const { input, tick, pending } = mount();
  input(); tick(150);
  input(); tick(150);
  input();
  expect(pending()).toBe(true);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  setSimpleView(true);
  expect(pending()).toBe(false);
  close?.();
  close = followSimpleView(document.documentElement);
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(true);
  setSimpleView(false);
  expect(document.documentElement.hasAttribute("data-editor-simple")).toBe(false);
});
