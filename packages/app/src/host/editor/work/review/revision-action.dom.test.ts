// @vitest-environment jsdom
// ED-CIJELI D08: the Mentor card's "Pošalji doradu" opens the existing send dialog through one window event;
// a port that cannot send (or the teacher) ignores it.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestRevisionAction } from "../../../../../../../src/components/editor/review/revision-action";
import { RevisionActionsHost } from "./ReviewHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("revision action event (ED-CIJELI D08)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });
  const mount = async (role: "student" | "teacher", send: boolean) => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503, headers: { "content-type": "application/json" } }));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port = { send: send ? async () => 200 : null, returnForRevision: null };
    await act(async () => { root?.render(h(RevisionActionsHost, { documentId: "doc-demo-1", role, today: "2026-12-01", port })); });
  };
  const opened = () => document.querySelectorAll("dialog[open]").length;

  it("opens the send dialog for a student whose port can send", async () => {
    await mount("student", true);
    expect(opened()).toBe(0);
    await act(async () => { requestRevisionAction("send"); });
    expect(opened()).toBe(1);
  });
  it("ignores it when the port cannot send, and for the teacher", async () => {
    await mount("student", false);
    await act(async () => { requestRevisionAction("send"); });
    expect(opened()).toBe(0);
    act(() => root?.unmount());
    await mount("teacher", true);
    await act(async () => { requestRevisionAction("send"); });
    expect(opened()).toBe(0);
  });
});
