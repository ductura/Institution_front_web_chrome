// @vitest-environment jsdom
// A part that does not arrive from the network is said in words; a dialog that does arrive takes the focus.
import { Dialog } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toolNotLoaded } from "./editor/toolbar/lazy-tool";
import { lazyDialog, lazyPart } from "./lazy-part";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const lost = () => Promise.reject(new Error("offline"));
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

describe("lazy parts", () => {
  let root: Root;
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  beforeEach(() => { root = createRoot(document.body.appendChild(document.createElement("main"))); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  it("says in place of a part that it did not load", async () => {
    const Part = lazyPart(lost);
    act(() => root.render(h(Part, {})));
    await settle();
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(toolNotLoaded);
  });

  it("asks for a part again when it is next shown", async () => {
    let calls = 0;
    const Part = lazyPart(() => (++calls === 1 ? lost() : Promise.resolve(() => h("p", null, "dio"))));
    act(() => root.render(h(Part, { key: 1 })));
    await settle();
    act(() => root.render(h(Part, { key: 2 })));
    await settle();
    expect(document.querySelector("main")?.textContent).toBe("dio");
  });

  it("says in a dialog that it did not load, and lets it be closed", async () => {
    const Part = lazyDialog<{ onClose: () => void }>(lost);
    const onClose = vi.fn();
    act(() => root.render(h(Part, { onClose })));
    await settle();
    const dialog = document.querySelector("dialog");
    expect(dialog?.textContent).toContain(toolNotLoaded);
    act(() => { dialog?.querySelector("button")?.click(); });
    expect(onClose).toHaveBeenCalled();
  });

  it("gives the focus to a dialog that arrives after it was asked for", async () => {
    const Loaded = ({ onClose }: { onClose: () => void }) => h(Dialog, { open: true, title: "Ogledni prozor", onClose, children: h("button", { type: "button" }, "U redu") });
    const Part = lazyDialog<{ onClose: () => void }>(async () => Loaded);
    act(() => root.render(h(Part, { onClose: () => {} })));
    await settle();
    expect(document.querySelector("dialog")?.contains(document.activeElement)).toBe(true);
  });
});

describe("parts fetched at the first use", () => {
  it("fetches the early parts at the first press or key, once, and no others", () => {
    const part = () => vi.fn(async () => () => null);
    const early = part();
    const dialog = part();
    const late = part();
    lazyPart(early, undefined, true);
    lazyDialog<{ onClose: () => void }>(dialog, true);
    lazyPart(late);
    expect(early).not.toHaveBeenCalled();

    window.dispatchEvent(new Event("keydown"));
    window.dispatchEvent(new Event("pointerdown"));

    expect(early).toHaveBeenCalledTimes(1);
    expect(dialog).toHaveBeenCalledTimes(1);
    expect(late).not.toHaveBeenCalled();
  });
});
