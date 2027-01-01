// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { restoreMessages as m } from "./messages.hr";
import { ParagraphRestore } from "./ParagraphRestore";
import type { ParagraphRestoring } from "./use-paragraph-restore";

/** R-12, invented text only. */
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

async function mount(restoring: ParagraphRestoring) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const replay = h("a", { href: "/reprodukcija" }, "Reprodukcija");
  await act(async () => { root!.render(h(ParagraphRestore, { revision: 3, restoring, replay })); });
  const press = (name: string) => act(async () => {
    [...host.querySelectorAll("button")].find((button) => button.textContent === name)!.click();
  });
  return { host, press };
}

describe("ParagraphRestore", () => {
  it("says the paragraph goes to the end, then offers a reason without asking for one", async () => {
    const undo = vi.fn(() => true);
    const restore = vi.fn(() => undo);
    const { host, press } = await mount({ read: async () => [{ id: "a", text: "Obrisani odlomak.", whole: true }], restore });
    expect(host.textContent).toContain(m.paragraphToEnd);
    expect(host.textContent).not.toContain(m.paragraphReason);
    expect(host.querySelector("a")).toBeNull();

    await press(m.restoreParagraph);
    expect(restore).toHaveBeenCalledExactlyOnceWith(3, "a");
    expect(host.querySelector('[role="status"]')!.textContent).toBe(m.paragraphRestored);
    expect(host.textContent).toContain(m.paragraphReason);
    expect(host.querySelector("a")!.getAttribute("href")).toBe("/reprodukcija");
    expect(host.querySelector("input, textarea, dialog")).toBeNull();

    await press(m.paragraphUndo);
    expect(undo).toHaveBeenCalledOnce();
    expect(host.textContent).toContain(m.paragraphUndone);
    expect(host.textContent).not.toContain(m.paragraphReason);
  });

  it("offers no reason when nothing was put back", async () => {
    const { host, press } = await mount({ read: async () => [{ id: "a", text: "Obrisani odlomak.", whole: true }], restore: () => null });
    await press(m.restoreParagraph);
    expect(host.querySelector('[role="alert"]')!.textContent).toBe(m.paragraphNotRestored);
    expect(host.textContent).not.toContain(m.paragraphReason);
  });

  it("lists a paragraph that is more than text with the reason and no button", async () => {
    const { host } = await mount({ read: async () => [{ id: "a", text: "S bilješkom.", whole: false }], restore: () => null });
    expect(host.textContent).toContain("S bilješkom.");
    expect(host.textContent).toContain(m.paragraphNotWhole);
    expect(host.querySelector("button")).toBeNull();
  });
});
