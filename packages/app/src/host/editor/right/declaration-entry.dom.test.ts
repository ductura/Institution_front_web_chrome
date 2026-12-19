// @vitest-environment jsdom
// ED-CIJELI D78: "Izjava o AI-ju" opens as a dialog of the editor from the entry button and from the window event.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestRevisionAction } from "../../../../../../src/components/editor/review/revision-action";
import { DeclarationHost } from "./DeclarationEntry";
import { declarationEntryHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("declaration dialog entry (ED-CIJELI D78)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });
  const mount = async (readOnly: boolean) => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503, headers: { "content-type": "application/json" } }));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(DeclarationHost, { assignmentId: "a-1", base: "", readOnly })); });
  };
  const opened = () => document.querySelectorAll("dialog[open]").length;

  it("opens from the button and from the event", async () => {
    await mount(false);
    expect(opened()).toBe(0);
    await act(async () => { requestRevisionAction("declaration"); });
    for (let n = 0; n < 50 && opened() === 0; n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(opened()).toBe(1);
  });
  it("is one row (icon, title, hint, chevron) that opens the dialog on click and can be focused", async () => {
    await mount(false);
    const row = document.querySelector("[data-declaration-entry] button") as HTMLButtonElement;
    expect(row.disabled).toBe(false);
    expect(row.querySelectorAll("svg")).toHaveLength(2);
    expect(row.querySelector("b")?.textContent).toBe(declarationEntryHr.title);
    expect(row.querySelector("small")?.textContent).toBe(declarationEntryHr.hint);
    row.focus();
    expect(document.activeElement).toBe(row);
    await act(async () => { row.click(); });
    for (let n = 0; n < 50 && opened() === 0; n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(opened()).toBe(1);
  });
  it("offers no way to open it once the work is submitted: the row is disabled and says so", async () => {
    await mount(true);
    const row = document.querySelector("[data-declaration-entry] button") as HTMLButtonElement;
    expect(row.disabled).toBe(true);
    expect(row.querySelector("small")?.textContent).toBe(declarationEntryHr.submitted);
  });
  it("ignores the palette's request once the work is submitted", async () => {
    await mount(true);
    await act(async () => { requestRevisionAction("declaration"); });
    for (let n = 0; n < 10; n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(opened()).toBe(0);
  });
});
