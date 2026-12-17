// @vitest-environment jsdom
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";

import { readResume, resumeKey, type ResumeStorage } from "./resume-model";

const schema = new Schema({
  nodes: {
    doc: { content: "block+", toDOM: () => ["div", 0] },
    paragraph: { content: "inline*", group: "block", toDOM: () => ["p", 0] },
    text: { group: "inline" },
  },
});

let view: EditorView;
let listeners: Array<() => void> = [];
const fake = () => ({
  get view() { return view; },
  get state() { return view.state; },
  isDestroyed: false,
  on: (_: string, fn: () => void) => { listeners.push(fn); },
  off: (_: string, fn: () => void) => { listeners = listeners.filter((l) => l !== fn); },
});
let editor: ReturnType<typeof fake>;
let ready = true;

vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({
  useLocalEditor: () => editor,
  useLocalReadyIfAny: () => ready,
}));

import { ResumePositionHost } from "./ResumePositionHost";

const memory = (): ResumeStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
};

let scroller: HTMLElement;
let host: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  listeners = [];
  ready = true;
  scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  Object.defineProperty(scroller, "scrollHeight", { value: 1000, configurable: true });
  Object.defineProperty(scroller, "clientHeight", { value: 400, configurable: true });
  const place = document.createElement("div");
  scroller.append(place);
  document.body.append(scroller);
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello world, this is the work.")])]);
  view = new EditorView(place, { state: EditorState.create({ doc }) });
  editor = fake();
  host = document.createElement("div");
  document.body.append(host);
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => setTimeout(cb, 0) as unknown as number);
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = ""; view.destroy(); });

const mount = (storage: ResumeStorage) => {
  const root = createRoot(host);
  act(() => { root.render(createElement(ResumePositionHost, { workId: "w1", storage })); });
  act(() => { vi.advanceTimersByTime(10); });
  return root;
};

describe("ResumePositionHost", () => {
  it("restores caret and scroll from the saved position", () => {
    const s = memory();
    s.data.set(resumeKey("w1"), JSON.stringify({ head: 8, scroll: 250 }));
    mount(s);
    expect(view.state.selection.head).toBe(8);
    expect(scroller.scrollTop).toBe(250);
  });

  it("clamps a stale position to the document and to the scrollable height", () => {
    const s = memory();
    s.data.set(resumeKey("w1"), JSON.stringify({ head: 99999, scroll: 99999 }));
    mount(s);
    expect(view.state.selection.head).toBe(view.state.doc.content.size - 1);
    expect(scroller.scrollTop).toBe(600);
  });

  it("opens at the start with nothing saved", () => {
    const s = memory();
    mount(s);
    expect(view.state.selection.head).toBe(1);
    expect(scroller.scrollTop).toBe(0);
  });

  it("saves on selection and scroll change, throttled, and not before the restore", () => {
    const s = memory();
    mount(s);
    scroller.scrollTop = 120;
    scroller.dispatchEvent(new Event("scroll"));
    scroller.dispatchEvent(new Event("scroll"));
    expect(readResume(s, "w1")).toBeNull();
    act(() => { vi.advanceTimersByTime(500); });
    expect(readResume(s, "w1")?.scroll).toBe(120);
    listeners.forEach((l) => l());
    act(() => { vi.advanceTimersByTime(500); });
    expect(readResume(s, "w1")?.head).toBe(view.state.selection.head);
  });

  it("does nothing while the work is still loading", () => {
    ready = false;
    const s = memory();
    s.data.set(resumeKey("w1"), JSON.stringify({ head: 8, scroll: 250 }));
    mount(s);
    expect(view.state.selection.head).toBe(1);
    expect(listeners.length).toBe(0);
  });
});
