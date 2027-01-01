// @vitest-environment jsdom
// STUD-GLAS-LOKALNI: the mounted host shows the missing local voice as a toast, not only in the live region.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { EditorState } from "@tiptap/pm/state";
import { Schema } from "@tiptap/pm/model";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readAloudHr as t } from "./messages.hr";

const toast = vi.fn();
let editor: unknown = null;
vi.mock("../../student/toast/StudentToasts", () => ({ useStudentToast: () => toast }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalEditor: () => editor }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

describe("ReadAloudHost without a local Croatian voice", () => {
  it("shows the message for every refused attempt and speaks nothing", async () => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak, cancel() {}, pause() {}, resume() {}, getVoices: () => [{ lang: "hr-HR", name: "Mrežni", voiceURI: "mrezni", localService: false }] });
    vi.stubGlobal("SpeechSynthesisUtterance", class {});
    const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*" }, text: {} } });
    const state = EditorState.create({ doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Ogledna rečenica.")])]) });
    editor = { state, isDestroyed: false, view: { dispatch() {} }, registerPlugin() {}, unregisterPlugin() {}, on() {}, off() {} };
    const { ReadAloudHost, readingOf } = await import("./ReadAloudHost");
    const root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => { root.render(createElement(ReadAloudHost)); });
    expect(toast).not.toHaveBeenCalled();
    await act(async () => { readingOf(editor as never).read("work"); });
    await act(async () => { readingOf(editor as never).read("work"); });
    expect(toast.mock.calls).toEqual([[t.status.noVoice, "error"], [t.status.noVoice, "error"]]);
    expect(document.querySelector("[data-read-aloud-status]")?.textContent).toBe(t.status.noVoice);
    expect(speak).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});

describe("the pause key of reading aloud (ED-POB-60)", () => {
  it("pauses and resumes while a reading runs, and does nothing when idle or with shortcuts off", async () => {
    const { bindReading } = await import("./ReadAloudHost");
    let state: "idle" | "reading" | "paused" = "idle";
    let keys = true;
    const reading = {
      read: () => true, stop: () => { state = "idle"; }, subscribe: () => () => {},
      pause: () => { state = "paused"; }, resume: () => { state = "reading"; },
      snapshot: () => ({ state, notice: null, refused: 0 }),
    };
    const bound = { isDestroyed: false, registerPlugin() {}, unregisterPlugin() {}, on() {}, off() {} };
    const unbind = bindReading(bound as never, reading, () => () => {}, () => keys);
    const press = () => {
      const event = new KeyboardEvent("keydown", { code: "KeyP", altKey: true, shiftKey: true, cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press()).toBe(false);
    state = "reading";
    expect(press()).toBe(true);
    expect(state).toBe("paused");
    press();
    expect(state).toBe("reading");
    keys = false;
    expect(press()).toBe(false);
    expect(state).toBe("reading");
    keys = true;
    unbind();
    state = "reading";
    expect(press()).toBe(false);
  });
});
