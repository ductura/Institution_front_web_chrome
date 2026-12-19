// @vitest-environment jsdom
// ED-CIJELI owner decision 10: the palette's start/end requests reach the footer.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { WritingSessionHost } from "./WritingSessionHost";
import { requestWritingSession } from "./session-request";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const doc = { descendants: () => undefined, forEach: () => undefined, content: { size: 0 }, textContent: "", textBetween: () => "" };
const editor = { isDestroyed: false, isEditable: true, state: { doc }, on: () => undefined, off: () => undefined } as never;

describe("requestWritingSession", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; window.localStorage.clear(); });
  it("start opens the goal dialog, end does nothing without a session", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(WritingSessionHost, { editor, scope: "s", workId: "w", readOnly: false })); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(0);
    await act(async () => { requestWritingSession("end"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(0);
    await act(async () => { requestWritingSession("start"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(1);
  });

  it("quiet: no row of its own, yet the palette's start still opens the goal dialog", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(WritingSessionHost, { editor, scope: "s", workId: "w", readOnly: false, quiet: true })); });
    expect(document.querySelector("[data-writing-session]")).toBeNull();
    expect(document.body.textContent).not.toContain("cilj za danas");
    await act(async () => { requestWritingSession("start"); });
    expect(document.querySelectorAll("dialog[open]").length).toBe(1);
  });
});
