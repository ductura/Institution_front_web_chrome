// @vitest-environment jsdom
// "Dodaci editora": the dialog states, the switches and the persisted choice. Invented work id.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ToolKey } from "../rules/profiles.ts";
import { readAddonChoices, resetAddonsForTest } from "./editor-addons";
import { EditorAddonsDialog } from "./EditorAddonsDialog";
import { editorAddonsHr as t } from "./messages.hr";
import { useEditorAddons } from "./useEditorAddons";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; localStorage.clear(); resetAddonsForTest(); });

function Live({ tools, onClose }: { tools: readonly ToolKey[]; onClose: () => void }) {
  const { choices } = useEditorAddons("w-1", tools);
  return h(EditorAddonsDialog, { work: "w-1", tools, choices, profileLabel: "Primjer fakultet", onClose });
}
function show(tools: readonly ToolKey[], onClose = () => {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(h(Live, { tools, onClose })));
}
const chip = (name: string) => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith(name + ":")) as HTMLButtonElement;

describe("Dodaci editora dialog", () => {
  it("shows the profile, the descriptions and the states", () => {
    show(["formula"]);
    const text = document.body.textContent ?? "";
    expect(text).toContain(t.intro("Primjer fakultet"));
    expect(text).toContain(t.formula.description + t.profileOn);
    expect(text).toContain(t.code.description + t.profileOff);
    expect(text).toContain(t.where);
    expect(chip("Formule").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Kod").getAttribute("aria-pressed")).toBe("false");
  });

  it("switches code on and formulas off, keeps the choices and names them", () => {
    show(["formula"]);
    act(() => chip("Kod").click());
    act(() => chip("Formule").click());
    expect(readAddonChoices("w-1")).toEqual({ code: true, formula: false });
    expect(document.body.textContent).toContain(t.code.description + t.choice);
    expect(chip("Formule").textContent).toBe(t.off);
    act(() => chip("Formule").click());
    expect(chip("Formule").textContent).toBe(t.on);
  });

  it("offers formulas where the assignment names no tool for them", () => {
    show(["code"]);
    expect(chip("Formule").disabled).toBe(false);
    expect(chip("Formule").getAttribute("aria-pressed")).toBe("true");
    expect(document.body.textContent).toContain(t.formula.description + t.standard);
    act(() => chip("Formule").click());
    expect(readAddonChoices("w-1")).toEqual({ formula: false });
  });

  it("closes with Gotovo", () => {
    const onClose = vi.fn();
    show([], onClose);
    act(() => [...document.querySelectorAll("button")].find((b) => b.textContent === t.done)!.click());
    expect(onClose).toHaveBeenCalled();
  });
});
