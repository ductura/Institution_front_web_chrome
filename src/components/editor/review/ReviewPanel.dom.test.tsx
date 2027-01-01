// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { ReviewPanel } from "./ReviewPanel";
import { readReviewDoc } from "./model";
import { answerChecksRequest, type ChecksRequest } from "./checks-runner";
import { TEXT_READ_DELAY_MS } from "../use-editor-read";
import { reviewMessagesHr as t } from "./messages.hr";

vi.mock("./model", { spy: true });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let editor: Editor;
const ids = ["hole"];
const jump = vi.fn();
const show = (documentId: string) => act(() => {
  root.render(<ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={ids} beforeJump={jump} />);
});
const button = (text: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === text)!;

function mount(worker?: unknown) {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal("Worker", worker);
  vi.stubGlobal("scrollBy", vi.fn());
  const place = document.createElement("div");
  const host = document.createElement("div");
  document.body.append(place, host);
  root = createRoot(host);
  editor = new Editor({ element: place, extensions: createEditorExtensionsV2(), content: "<p>Primjer [?].</p>" });
  vi.spyOn(editor.view, "coordsAtPos").mockReturnValue({ left: 0, right: 1, top: 0, bottom: 1 });
  show("prvi");
}

afterEach(() => {
  act(() => root.unmount());
  editor.destroy();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reads on open, keeps the list but blocks stale jumps and reads once after typing", () => {
  mount();
  expect(readReviewDoc).toHaveBeenCalledTimes(1);
  const go = button(t.goTo);
  expect(go).toBeDefined();
  for (const letter of "odlomak") {
    act(() => { editor.commands.insertContent(letter); });
    act(() => { vi.advanceTimersByTime(35); });
  }
  expect(button(t.goTo)).toBe(go);
  act(() => go.click());
  expect(jump).not.toHaveBeenCalled();
  expect(readReviewDoc).toHaveBeenCalledTimes(1);
  act(() => { vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
  expect(readReviewDoc).toHaveBeenCalledTimes(2);
  expect(readReviewDoc).toHaveBeenLastCalledWith(editor.state.doc);
  act(() => button(t.goTo).click());
  expect(jump).toHaveBeenCalledOnce();
  expect(readReviewDoc).toHaveBeenCalledTimes(2);
});

it("does not copy an old summary, and switches work without waiting for the old timer", () => {
  mount();
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const writeText = vi.fn();
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
  act(() => button(t.digestOpen).click());
  const copy = button(t.digest.copy);
  expect(copy).toBeDefined();
  act(() => { editor.commands.setContent("<p>Drugi rad.</p>"); copy.click(); });
  expect(writeText).not.toHaveBeenCalled();
  show("drugi");
  expect(button(t.goTo)).toBeUndefined();
  expect(document.querySelector("dialog[open]")).toBeNull();
  expect(readReviewDoc).toHaveBeenCalledTimes(2);
  act(() => { vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
  expect(readReviewDoc).toHaveBeenCalledTimes(2);
});

it("keeps a previous answer inert until the worker replies for the new text", async () => {
  const requests: ChecksRequest[] = [];
  let receive: EventListener;
  class HeldWorker {
    addEventListener(type: string, listener: EventListener) {
      if (type === "message") receive = listener;
    }
    postMessage(request: ChecksRequest) { requests.push(request); }
  }
  const reply = async () => {
    await act(async () => { receive(new MessageEvent("message", { data: answerChecksRequest(requests.shift()!) })); });
  };
  mount(HeldWorker);
  await reply();
  const go = button(t.goTo);
  expect(go).toBeDefined();
  act(() => { editor.commands.setContent("<p>Ispravljeno.</p>"); });
  act(() => { vi.advanceTimersByTime(TEXT_READ_DELAY_MS); });
  expect(requests).toHaveLength(1);
  expect(button(t.goTo)).toBe(go);
  act(() => go.click());
  expect(jump).not.toHaveBeenCalled();
  await reply();
  expect(button(t.goTo)).toBeUndefined();
  expect(document.querySelector("section[aria-busy=false]")).not.toBeNull();
});

it("underlines a listed finding in the text until its rule is switched off", () => {
  mount();
  const marked = () => Array.from(editor.view.dom.querySelectorAll("[data-finding]"), (el) => el.textContent);
  expect(marked()).toEqual(["[?]"]);
  act(() => button(t.notAnError).click());
  expect(marked()).toEqual([]);
  act(() => root.render(null));
  expect(marked()).toEqual([]);
});
