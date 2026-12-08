// @vitest-environment jsdom
// E-7 `bez-mreze`: the offline note of the work frame shows only while the browser reports no network,
// appears when it goes offline, goes away when it comes back, and speaks politely (role="status"). Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OfflineBanner } from "./frame";
import { workText } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STATUS = '[role="status"]';
let root: Root | null = null;
let mount: HTMLDivElement | null = null;
let onLine: boolean;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); root = null; mount = null; vi.restoreAllMocks(); });

async function render(online: boolean) {
  onLine = online;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => onLine);
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => { root!.render(h(OfflineBanner)); });
}
const go = async (online: boolean) => {
  onLine = online;
  await act(async () => { window.dispatchEvent(new Event(online ? "online" : "offline")); });
};

describe("OfflineBanner", () => {
  it("renders nothing while the browser reports a network", async () => {
    await render(true);
    expect(mount!.innerHTML).toBe("");
    expect(mount!.querySelector(STATUS)).toBeNull();
  });

  it("shows the Croatian offline note at once when the page opens without a network", async () => {
    await render(false);
    const note = mount!.querySelector(STATUS);
    expect(note).not.toBeNull();
    expect(note!.querySelector("b")!.textContent!.trim()).toBe(workText.offlineLead);
    expect(note!.textContent).toContain(workText.offlineBody);
    expect(note!.textContent).toContain("Bez mreže.");
    expect(note!.textContent).toContain("Tekst se sprema na ovom uređaju.");
  });

  it("appears when the browser goes offline and disappears when it comes back", async () => {
    await render(true);
    expect(mount!.querySelector(STATUS)).toBeNull();
    await go(false);
    const note = mount!.querySelector(STATUS);
    expect(note).not.toBeNull();
    expect(note!.textContent).toBe(`${workText.offlineLead} ${workText.offlineBody}`);
    await go(true);
    expect(mount!.querySelector(STATUS)).toBeNull();
    expect(mount!.innerHTML).toBe("");
  });

  it("follows repeated changes of the network", async () => {
    await render(true);
    await go(false);
    await go(true);
    await go(false);
    expect(mount!.querySelector(STATUS)).not.toBeNull();
  });

  it("stops listening once unmounted", async () => {
    await render(true);
    const remove = vi.spyOn(window, "removeEventListener");
    await act(async () => { root!.unmount(); });
    root = null;
    const types = remove.mock.calls.map(([type]) => type);
    expect(types).toContain("online");
    expect(types).toContain("offline");
  });
});
