// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InstallApp } from "./InstallApp";
import { captureInstallPrompt } from "./install-prompt";

let host: HTMLDivElement;
let root: Root;
const button = () => host.querySelector("button");

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  captureInstallPrompt();
  await act(async () => root.render(createElement(InstallApp)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe("IDE-T5: the install button", () => {
  it("shows only while the browser offers installation, and asks once", () => {
    expect(button()).toBeNull();

    const prompt = vi.fn(async () => {});
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
    act(() => void window.dispatchEvent(offer));
    expect(offer.defaultPrevented).toBe(true);

    expect(button()?.textContent).toBe("Instaliraj");
    act(() => button()!.click());
    expect(prompt).toHaveBeenCalledOnce();
    expect(button()).toBeNull();
  });

  it("goes away once the app is installed", () => {
    act(() => void window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn() })));
    act(() => void window.dispatchEvent(new Event("appinstalled")));
    expect(button()).toBeNull();
  });
});
