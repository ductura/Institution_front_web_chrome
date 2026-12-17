// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { AppearanceButton, AppearanceProvider } from "./Appearance";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("closes one layer at a time and restores the account toggle if its menu collapsed", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const escape = (cancel = false) => {
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    if (cancel) event.preventDefault();
    act(() => { document.activeElement?.dispatchEvent(event); });
    return event;
  };
  try {
    act(() => root.render(h(AppearanceProvider, { children: h("div", {},
      h("button", { "aria-controls": "account" }, "Račun"),
      h("div", { id: "account" }, h(AppearanceButton, {}))) })));
    const opener = host.querySelector<HTMLButtonElement>("#account button")!;
    opener.focus();
    act(() => opener.click());
    expect(document.activeElement).toBe(host.querySelector(".close"));
    escape(true);
    expect(host.querySelector("aside")).not.toBeNull();
    expect(escape().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(opener);
    act(() => opener.click());
    host.querySelector("#account")!.setAttribute("inert", "");
    act(() => host.querySelector<HTMLButtonElement>(".close")!.click());
    expect(document.activeElement).toBe(host.querySelector("[aria-controls=account]"));
  } finally {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
  }
});
