// @vitest-environment jsdom
// The thesis of the rail is written in a modal dialog of the sample's look (not in a field unfolding in the panel).
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RailThesis } from "./RailThesis";
import { leftHr as t } from "./messages.hr";

vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditor: () => ({ isDestroyed: false, isEditable: true }),
}));
vi.mock("./use-left", async (original) => {
  const { useState } = await import("react");
  return {
    ...(await original<Record<string, unknown>>()),
    useEditorRead: () => true,
    useDeviceValue: (_k: string, _id: string, _p: unknown, initial: unknown) => useState(initial),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

describe("RailThesis", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(createElement(RailThesis, { workId: "rad-1" })); });
  });
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const rail = () => host.querySelector<HTMLButtonElement>("[data-rail-thesis] > button")!;
  const click = async (el: Element) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const type = async (value: string) => {
    const field = document.body.querySelector<HTMLTextAreaElement>("dialog textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const named = (text: string) => [...document.body.querySelectorAll("dialog button")].find((b) => b.textContent === text)!;

  it("opens a dialog with the field, and saves the sentence into the rail button", async () => {
    expect(rail().textContent).toBe(t.thesis.addInRail);
    expect(document.body.querySelector("dialog")).toBeNull();
    await click(rail());
    const dialog = document.body.querySelector("dialog")!;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.querySelector("h2")?.textContent).toBe(t.thesis.label);
    await type("Zašto ljeto?");
    await click(named(t.thesis.save));
    expect(document.body.querySelector("dialog")).toBeNull();
    expect(rail().textContent).toBe("Zašto ljeto?");
  });

  it("keeps the old sentence on Odustani", async () => {
    await click(rail());
    await type("Odbačeno");
    await click(named(t.thesis.cancel));
    expect(document.body.querySelector("dialog")).toBeNull();
    expect(rail().textContent).toBe(t.thesis.addInRail);
  });
});
