// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { CommandPalette } from "./CommandPalette";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; opening it only marks it open.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

function show(props: { title?: string; emptyText?: string }) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<CommandPalette open commands={[]} onRun={() => undefined} onClose={() => undefined} {...props} />));
}

describe("command palette words", () => {
  it("keeps the editor's words by default", () => {
    show({});
    expect(document.querySelector('[role="listbox"]')?.getAttribute("aria-label")).toBe("Naredbe");
    expect(document.body.textContent).toContain("Nema takve naredbe.");
  });
  it("takes a title and an empty line from the host (STU-PRETRAGA)", () => {
    show({ title: "Pretraga", emptyText: "Ništa ne odgovara upitu." });
    expect(document.querySelector('[role="listbox"]')?.getAttribute("aria-label")).toBe("Pretraga");
    expect(document.body.textContent).toContain("Pretraga");
    expect(document.body.textContent).toContain("Ništa ne odgovara upitu.");
    expect(document.body.textContent).not.toContain("Naredbe");
  });
});
