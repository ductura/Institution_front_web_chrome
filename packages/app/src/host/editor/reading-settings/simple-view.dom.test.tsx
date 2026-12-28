// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ShellView } from "../shell/ShellView";
import { ReadingSettingsDialog } from "./ReadingSettingsDialog";
import { SIMPLE_VIEW_KEY } from "./simple-view";
import { readingSettingsHr as t } from "./messages.hr";

vi.mock("./use-editor-settings", () => ({ useEditorSettings: () => undefined }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const html = document.documentElement;
const draw = (open: boolean) => act(() => root.render(
  <ShellView historyAvailable={false}><ReadingSettingsDialog open={open} onClose={() => undefined} /></ShellView>,
));
const choice = () => [...document.querySelectorAll("label")].find(label => label.textContent === t.simpleView)!.querySelector("input")!;
const reset = () => [...document.querySelectorAll("button")].find(button => button.textContent === t.reset)!;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  localStorage.clear();
  html.removeAttribute("data-animation");
  html.removeAttribute("data-display-motion");
});

it("applies the local choice before opening settings, resets it and keeps profile choices intact", () => {
  html.dataset.animation = "less";
  html.dataset.displayMotion = "reduce";
  localStorage.setItem(SIMPLE_VIEW_KEY, "1");
  draw(false);
  expect(html.hasAttribute("data-editor-simple")).toBe(true);
  draw(true);
  expect(choice().checked).toBe(true);
  expect(reset().disabled).toBe(false);
  act(() => reset().click());
  expect(choice().checked).toBe(false);
  expect(reset().disabled).toBe(true);
  expect(localStorage.getItem(SIMPLE_VIEW_KEY)).toBeNull();
  expect(html.hasAttribute("data-editor-simple")).toBe(false);
  act(() => choice().click());
  draw(false);
  expect(localStorage.getItem(SIMPLE_VIEW_KEY)).toBe("1");
  expect(html.hasAttribute("data-editor-simple")).toBe(true);
  act(() => root.render(null));
  expect(html.hasAttribute("data-editor-simple")).toBe(false);
  expect(html.dataset.animation).toBe("less");
  expect(html.dataset.displayMotion).toBe("reduce");
});

it("keeps the in-memory choice when browser storage is blocked", async () => {
  vi.resetModules();
  const { simpleView, setSimpleView } = await import("./simple-view");
  for (const method of ["getItem", "setItem", "removeItem"] as const) {
    vi.spyOn(Storage.prototype, method).mockImplementation(() => { throw new Error("blocked"); });
  }
  expect(simpleView()).toBe(false);
  setSimpleView(true);
  expect(simpleView()).toBe(true);
  setSimpleView(false);
  expect(simpleView()).toBe(false);
});
