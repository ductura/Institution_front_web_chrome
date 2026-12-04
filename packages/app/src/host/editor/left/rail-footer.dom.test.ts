// @vitest-environment jsdom
// ED-CIJELI (left panel): the rail footer is a button (prototype .rfoot) that opens the "Napredak" section.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { RailFooter } from "./LeftSectionsHost";

vi.mock("./use-left", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useWorkSnapshot: () => ({ total: 1200 }),
}));

describe("rail footer", () => {
  it("opens the Napredak section when pressed", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    host.setAttribute("data-panel-scroll", "");
    host.innerHTML = `<div data-rail-sections><details><summary>Rokovi</summary></details><details><summary>${editorPanelLayoutsHr.leftSections.progress}</summary></details></div>`;
    document.body.append(host);
    const mount = document.createElement("div");
    host.append(mount);
    const root = createRoot(mount);
    await act(async () => { root.render(createElement(RailFooter, { range: null, dueAt: null })); });
    const button = mount.querySelector<HTMLButtonElement>("button[data-rail-foot]")!;
    expect(button.textContent).toBe("1 200 riječi");
    const [other, progress] = Array.from(host.querySelectorAll("details"));
    await act(async () => { button.click(); });
    expect(progress!.open).toBe(true);
    expect(other!.open).toBe(false);
    await act(async () => { root.unmount(); });
    host.remove();
  });
});
