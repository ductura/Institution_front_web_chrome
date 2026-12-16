// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Dialog } from "./Dialog";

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
