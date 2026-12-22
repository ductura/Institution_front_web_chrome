// @vitest-environment jsdom
// The new-comment dialog offers no „Diktiraj”, also in a browser that has its own speech recognition.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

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
afterEach(() => { host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });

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

describe("comment dictation", () => {
  it("is not offered", async () => {
    vi.stubGlobal("webkitSpeechRecognition", class { static available = async () => "available"; });
    await openNewComment();
    expect(host!.textContent).toContain(t.newText);
    expect(Array.from(host!.querySelectorAll("button")).some((b) => b.textContent === "Diktiraj")).toBe(false);
    act(() => root!.unmount());
  });
});
