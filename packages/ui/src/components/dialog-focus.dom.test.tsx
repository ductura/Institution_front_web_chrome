// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { Dialog } from "./Dialog";
import { Drawer } from "./drawer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

it("skips unavailable controls on open and when tabbing in either direction", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const tab = (shiftKey = false) => document.activeElement?.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }),
  );
  try {
    await act(async () => root.render(
      <Dialog open title="Unos" onClose={() => undefined}>
        <section hidden><button>Skriveno</button></section>
        <button id="first">Prvi</button>
        <button tabIndex={-1}>Izvan redoslijeda</button>
        <fieldset disabled><input /></fieldset>
        <div inert><button>Nedostupno</button></div>
        <div style={{ display: "none" }}><button>Sakriveno</button></div>
        <button id="last">Zadnji</button>
      </Dialog>,
    ));
    expect(document.activeElement?.id).toBe("first");
    tab();
    expect(document.activeElement?.id).toBe("last");
    tab(true);
    expect(document.activeElement?.id).toBe("first");
    host.querySelector("section")!.hidden = false;
    tab(true);
    expect(document.activeElement?.textContent).toBe("Skriveno");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it.each([["Dialog", Dialog], ["Drawer", Drawer]] as const)("%s stays open when a selection begun in a field is let go beside it", async (_, Shell) => {
  document.documentElement.setAttribute("data-editor-look", "");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const close = vi.fn();
  try {
    await act(async () => root.render(<Shell open side="right" title="Unos" onClose={close}><textarea /></Shell>));
    const dialog = host.querySelector("dialog")!;
    // jsdom gives the dialog an empty box at 0,0, so a point at 5,5 lies beside it.
    const beside = { bubbles: true, clientX: 5, clientY: 5 };
    const press = (from: Element) => act(async () => {
      from.dispatchEvent(new MouseEvent("pointerdown", beside));
      dialog.dispatchEvent(new MouseEvent("click", beside));
    });
    await press(host.querySelector("textarea")!);
    expect(close).not.toHaveBeenCalled();
    await press(dialog);
    expect(close).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.removeAttribute("data-editor-look");
  }
});
