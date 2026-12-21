// @vitest-environment jsdom
// Review fix: a running comment dictation is stopped when the comments panel unmounts (the microphone must not stay on).
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const stop = vi.fn();
const onDevice = vi.hoisted(() => ({ ok: true }));
vi.mock("@/components/editor/addons/speech", () => ({
  dictationAvailable: async () => onDevice.ok,
  startDictation: () => stop,
  readAloud: () => false,
  stopReading: () => undefined,
}));

import { askComment } from "./ask-comment";
import { CommentsPanel } from "./CommentsPanel";
import { fakeCommentsPort } from "./fake-port";
import { commentsHr as t } from "./messages.hr";
import type { Selection } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { host?.remove(); root = null; host = null; stop.mockClear(); });

async function openNewComment() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const selection = (): Selection => ({ from: 1, to: 5, quote: "Uvod", at: Date.now(), sameParagraph: true });
  await act(async () => {
    root!.render(h(CommentsPanel, { workId: "rad-demo", role: "student", submitted: false, port: fakeCommentsPort([]),
      selection, docSize: () => 200, onJump: () => {} }));
  });
  await act(async () => { askComment("Pitanje uz poglavlje: "); });
}

describe("comment dictation on unmount", () => {
  it("stops the running dictation when the panel goes away with the dialog still open", async () => {
    await openNewComment();
    const dictate = Array.from(host!.querySelectorAll("button")).find((b) => b.textContent === t.dictate);
    expect(dictate).toBeDefined();
    await act(async () => { dictate!.click(); });
    expect(stop).not.toHaveBeenCalled();
    act(() => root!.unmount());
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("shows no Diktiraj without on-device recognition", async () => {
    onDevice.ok = false;
    await openNewComment();
    expect(host!.textContent).toContain(t.newText);
    expect(Array.from(host!.querySelectorAll("button")).some((b) => b.textContent === t.dictate)).toBe(false);
    act(() => root!.unmount());
  });
});
