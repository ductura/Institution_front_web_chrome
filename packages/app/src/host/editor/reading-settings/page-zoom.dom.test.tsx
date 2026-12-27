// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pageZoomNow, savePageZoom } from "@/components/editor/layout/page-zoom";
import { ShellView } from "../shell/ShellView";
import { ReadingSettingsDialog, type ReadingViewControls } from "./ReadingSettingsDialog";
import { readingSettingsHr as t } from "./messages.hr";

vi.mock("./use-editor-settings", () => ({ useEditorSettings: () => undefined }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const view: ReadingViewControls = {
  shell: "dark", onShell: () => undefined, sheet: "light", onSheet: () => undefined,
  zoomPercent: 100, canSmaller: true, canLarger: true, onZoom: () => undefined, toggles: [],
};
const draw = (width: number) => {
  window.innerWidth = width;
  act(() => root.render(<ShellView historyAvailable={false}><ReadingSettingsDialog open onClose={() => undefined} view={view} /></ShellView>));
};
const select = () => [...document.querySelectorAll("label")].find(label => label.textContent?.startsWith(t.pageZoom.label))?.querySelector("select");
const reset = () => [...document.querySelectorAll("button")].find(button => button.textContent === t.reset)!;

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  savePageZoom("normal");
  localStorage.clear();
});

it("offers the two page zooms on a wide screen, keeps the choice and resets it", () => {
  draw(1440);
  expect([...select()!.options].map((o) => o.textContent)).toEqual([t.pageZoom.normal, t.pageZoom.width, t.pageZoom.page]);
  act(() => {
    select()!.value = "page";
    select()!.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(pageZoomNow()).toBe("page");
  expect(reset().disabled).toBe(false);
  act(() => reset().click());
  expect(pageZoomNow()).toBe("normal");
  expect(select()!.value).toBe("normal");
});

it("offers none on a phone, where the text reflows", () => {
  draw(390);
  expect(select()).toBeUndefined();
});
