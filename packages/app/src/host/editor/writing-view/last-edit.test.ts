// @vitest-environment jsdom
import type { Editor } from "@tiptap/core";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { expect, it, vi } from "vitest";
import { claimDevice, DEVICE_OWNER_KEY, forgetPersonOnDevice } from "@/client/device-forget";
import { editPlace, locateEdit, useLastEdit } from "./last-edit";

const schema = new Schema({ nodes: {
  doc: { content: "paragraph+" }, text: {},
  paragraph: { content: "text*", attrs: { nodeId: { default: null } } },
} });
const line = (nodeId: string, value: string) => schema.node("paragraph", { nodeId }, schema.text(value));
const body = line("body", "Uvod i cilj");
const doc = schema.node("doc", null, [body]);

it("retains a stable block and cursor offset, even when preceding chapters move", () => {
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, 5) });
  const point = editPlace(state);
  expect(point).toEqual({ block: "body", offset: 4 });
  const before = line("first", "Sažetak");
  expect(locateEdit(schema.node("doc", null, [before, body]), point)).toBe(before.nodeSize + 5);
  expect(editPlace(state.apply(state.tr.setSelection(TextSelection.create(doc, 2, 4))))).toBeNull();
});

it("rejects stale, ambiguous, malformed and mid-character positions", () => {
  for (const raw of [null, 3, {}, { block: "missing", offset: 0 }, { block: "body", offset: 200 },
    { block: "body", offset: 0.1 }, { block: "body", offset: -1 }]) expect(locateEdit(doc, raw)).toBeNull();
  const point = { block: "body", offset: 1 };
  expect(locateEdit(schema.node("doc", null, [body, body]), point)).toBeNull();
  expect(locateEdit(schema.node("doc", null, [line("body", "📚 Tekst")]), point)).toBeNull();
});

it.each(["bulletItem", "orderedItem"])("resumes a flat %s by its own id, regardless of indentation", (type) => {
  const listSchema = new Schema({ nodes: {
    doc: { content: "block+" }, text: {},
    [type]: { group: "block", content: "text*", attrs: { nodeId: { default: null }, level: { default: 0 } } },
  } });
  const item = listSchema.node(type, { nodeId: "item1", level: 2 }, listSchema.text("Tekst"));
  const list = listSchema.node("doc", null, [item]);
  const point = editPlace(EditorState.create({ doc: list, selection: TextSelection.create(list, 4) }));
  expect(point).toEqual({ block: "item1", offset: 3 });
  expect(locateEdit(list, point)).toBe(4);
});

it("forgets the previous paragraph after typing in an atom cell or an unaddressable block", () => {
  const key = "ductura.editor.edit-place.example";
  const dom = document.createElement("div");
  dom.innerHTML = '<table><tbody><tr><td tabindex="0" data-row="0"></td></tr></tbody></table>';
  document.body.append(dom);
  const root = createRoot(document.createElement("div"));
  let update = () => {};
  let resume: () => boolean = () => false;
  const editor = {
    state: EditorState.create({ doc, selection: TextSelection.create(doc, 5) }),
    view: { dom }, isEditable: true, isFocused: true,
    on: (_name: string, fn: () => void) => { update = fn; },
    off: () => {},
  };
  function Fixture() {
    resume = useLastEdit(editor as unknown as Editor, "example", true);
    return null;
  }
  try {
    claimDevice(ANA);
    flushSync(() => root.render(createElement(Fixture)));
    update();
    expect(sessionStorage.getItem(key)).toBe(JSON.stringify({ block: "body", offset: 4 }));
    editor.isFocused = false;
    update();
    expect(sessionStorage.getItem(key)).not.toBeNull();
    const cell = dom.querySelector("td")!;
    cell.focus();
    update();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(resume()).toBe(false);
    cell.blur();
    editor.isFocused = true;
    update();
    expect(sessionStorage.getItem(key)).not.toBeNull();
    editor.state = EditorState.create({ doc: schema.node("doc", null, [line("", "Tekst")]) });
    update();
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(resume()).toBe(false);
  } finally {
    root.unmount();
    dom.remove();
    sessionStorage.removeItem(key);
    localStorage.clear();
  }
});

it("ED-POB-10: a closed browser finds the place again, and a sign-out leaves nothing to come back", () => {
  const key = "ductura.editor.edit-place.example";
  const dom = document.createElement("div");
  document.body.append(dom);
  let update = () => {};
  let resume: () => boolean = () => false;
  const at: number[] = [];
  const chain = { focus: () => chain, setTextSelection: (pos: number) => { at.push(pos); return chain; }, scrollIntoView: () => chain, run: () => true };
  const editor = {
    state: EditorState.create({ doc, selection: TextSelection.create(doc, 5) }),
    view: { dom }, isEditable: true, isFocused: true, chain: () => chain,
    on: (_name: string, fn: () => void) => { update = fn; },
    off: () => {},
  };
  function Fixture() {
    resume = useLastEdit(editor as unknown as Editor, "example", true);
    return null;
  }
  const open = () => {
    const root = createRoot(document.createElement("div"));
    flushSync(() => root.render(createElement(Fixture)));
    return root;
  };
  claimDevice("a".repeat(64));
  let root = open();
  try {
    update();
    editor.state = EditorState.create({ doc, selection: TextSelection.create(doc, 8) });
    update();
    // Inside one block the device waits for the page to be left; the tab has every letter.
    expect(localStorage.getItem(key)).toBe(JSON.stringify({ block: "body", offset: 4 }));
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem(key)).toBe(JSON.stringify({ block: "body", offset: 7 }));
    flushSync(() => root.unmount());
    sessionStorage.clear();
    root = open();
    expect(resume()).toBe(true);
    expect(at).toEqual([8]);

    update();
    sessionStorage.clear();
    localStorage.clear();
    window.dispatchEvent(new Event("pagehide"));
    flushSync(() => root.unmount());
    expect(localStorage.length).toBe(0);
  } finally {
    flushSync(() => root.unmount());
    dom.remove();
    sessionStorage.clear();
    localStorage.clear();
  }
});

/** A tab with the work open, and what another tab of this browser does: the storage of this tab is not in its reach. */
function openTab() {
  const key = "ductura.editor.edit-place.example";
  const dom = document.createElement("div");
  document.body.append(dom);
  let update = () => {};
  const editor = {
    state: EditorState.create({ doc, selection: TextSelection.create(doc, 5) }),
    view: { dom }, isEditable: true, isFocused: true,
    on: (_name: string, fn: () => void) => { update = fn; },
    off: () => {},
  };
  function Fixture({ writable }: { writable: boolean }) {
    useLastEdit(editor as unknown as Editor, "example", writable);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  const draw = (writable: boolean) => flushSync(() => root.render(createElement(Fixture, { writable })));
  draw(true);
  return {
    key, draw, write: () => update(),
    type: (text: string) => {
      editor.state = editor.state.apply(editor.state.tr.insertText(text));
      update();
    },
    leave: () => window.dispatchEvent(new Event("pagehide")),
    close: () => { flushSync(() => root.unmount()); dom.remove(); },
  };
}
const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const elsewhere = { length: 0, key: () => null, removeItem: () => {} };
const open = () => Object.keys(localStorage).filter((key) => key.startsWith("ductura.editor.edit-place."));

it("ED-POB-10: leaving the route before the timer keeps the final offset on the device", () => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  try {
    tab.write();
    tab.type("abc");
    vi.advanceTimersByTime(900);
    const latest = JSON.stringify({ block: "body", offset: 7 });
    expect(sessionStorage.getItem(tab.key)).toBe(latest);
    expect(localStorage.getItem(tab.key)).toBe(JSON.stringify({ block: "body", offset: 4 }));
    tab.close(); // A route change has no pagehide. The tab can then disappear.
    sessionStorage.clear();
    expect(localStorage.getItem(tab.key)).toBe(latest);
    localStorage.removeItem(tab.key);
    vi.advanceTimersByTime(1000);
    expect(localStorage.getItem(tab.key)).toBeNull();
  } finally {
    tab.close();
    sessionStorage.clear();
    localStorage.clear();
    vi.useRealTimers();
  }
});

it.each(["sign-out", "other account", "other tab", "missing", "malformed"])(
  "leaving with a pending offset never writes through %s", (change) => {
    sessionStorage.clear();
    localStorage.clear();
    if (change === "malformed") localStorage.setItem(DEVICE_OWNER_KEY, "broken");
    else if (change !== "missing") claimDevice(ANA);
    const tab = openTab();
    try {
      tab.write();
      tab.type("abc");
      if (change === "sign-out") forgetPersonOnDevice(localStorage, elsewhere);
      if (change === "other account") claimDevice(BOR);
      if (change === "other tab") localStorage.setItem(tab.key, JSON.stringify({ block: "other", offset: 2 }));
      const before = localStorage.getItem(tab.key);
      if (change !== "other tab") expect(before).toBeNull();
      tab.close();
      expect(localStorage.getItem(tab.key)).toBe(before);
      if (change !== "other tab") expect(sessionStorage.getItem(tab.key)).toBeNull();
    } finally {
      tab.close();
      sessionStorage.clear();
      localStorage.clear();
    }
  },
);

it.each([true, false])("a sign-out in another tab leaves no place for the next person (heard at once: %s)", (heard) => {
  sessionStorage.clear();
  localStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  try {
    tab.write();
    expect(open()).toEqual([tab.key]);
    forgetPersonOnDevice(localStorage, elsewhere);
    expect(sessionStorage.getItem(tab.key)).not.toBeNull();
    if (heard) {
      window.dispatchEvent(new StorageEvent("storage"));
      expect(sessionStorage.getItem(tab.key)).toBeNull();
    }
    tab.write();
    tab.leave();
    tab.draw(false);
    expect(open()).toEqual([]);
    expect(sessionStorage.getItem(tab.key)).toBeNull();

    claimDevice(BOR);
    // The old tab turns editable again under the next person: it stays the first person's.
    tab.draw(true);
    tab.write();
    tab.leave();
    tab.close();
    expect(open()).toEqual([]);
    expect(sessionStorage.length).toBe(0);
    forgetPersonOnDevice(localStorage, elsewhere);
    expect(Object.keys(localStorage).filter((key) => key.includes(BOR))).toEqual([]);

    // The first person's place waits for them, and only for them.
    claimDevice(ANA);
    expect(open()).toEqual([tab.key]);
  } finally {
    tab.close();
    sessionStorage.clear();
    localStorage.clear();
  }
});

it.each([true, false])("a page closed before it sees the other tab's change writes nothing back (pagehide first: %s)", (hideFirst) => {
  sessionStorage.clear();
  localStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  try {
    tab.write();
    tab.write();
    forgetPersonOnDevice(localStorage, elsewhere);
    // The message about the sign-out is faster than the storage: this page still reads the old mark.
    localStorage.setItem(DEVICE_OWNER_KEY, ANA);
    if (hideFirst) tab.leave();
    tab.close();
    tab.leave();
    expect(open()).toEqual([]);
    localStorage.removeItem(DEVICE_OWNER_KEY);
    window.dispatchEvent(new StorageEvent("storage"));
    expect(sessionStorage.length).toBe(0);
  } finally {
    tab.close();
    sessionStorage.clear();
    localStorage.clear();
  }
});

it("keeps the last input after visibilitychange without a timer, only for the owner who opened the work", () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  sessionStorage.clear();
  localStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  const saved = () => JSON.parse(localStorage.getItem(tab.key) ?? "null");
  try {
    tab.type("a");
    tab.type("b");
    expect(saved()).toEqual({ block: "body", offset: 5 });
    visibility.mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(saved()).toEqual({ block: "body", offset: 6 });

    // A mobile keyboard may commit a final letter after the page is already hidden.
    tab.type("č");
    expect(saved()).toEqual({ block: "body", offset: 7 });

    claimDevice(BOR);
    tab.type("d");
    expect(sessionStorage.getItem(tab.key)).toBeNull();
    expect(saved()).toBeNull();
    claimDevice(ANA);
    expect(saved()).toEqual({ block: "body", offset: 7 });
  } finally {
    tab.close();
    visibility.mockRestore();
    vi.useRealTimers();
    sessionStorage.clear();
    localStorage.clear();
  }
});

it("inside one block the device gets the place a second after the last letter", () => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  try {
    tab.write();
    localStorage.removeItem(tab.key);
    tab.write();
    vi.advanceTimersByTime(900);
    tab.write();
    vi.advanceTimersByTime(900);
    expect(open()).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(open()).toEqual([tab.key]);
  } finally {
    tab.close();
    vi.useRealTimers();
    sessionStorage.clear();
    localStorage.clear();
  }
});

it("another person signing in without a sign-out ends it the same way, and an unmarked device gets nothing", () => {
  sessionStorage.clear();
  localStorage.clear();
  const unmarked = openTab();
  unmarked.write();
  unmarked.close();
  expect(open()).toEqual([]);
  sessionStorage.clear();
  claimDevice(ANA);
  const tab = openTab();
  try {
    tab.write();
    claimDevice(BOR);
    tab.close();
    window.dispatchEvent(new StorageEvent("storage"));
    expect(open()).toEqual([]);
    expect(sessionStorage.length).toBe(0);
  } finally {
    sessionStorage.clear();
    localStorage.clear();
  }
});

it.each(["before jump", "while following", "missing", "unknown at open", "invalid mark", "same owner"])(
  "IDE-S9: checks who owns the place before restoring, following and resuming (%s)", (change) => {
    vi.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    if (change !== "unknown at open") claimDevice(ANA);
    if (change === "invalid mark") localStorage.setItem(DEVICE_OWNER_KEY, "broken");
    const key = "ductura.editor.edit-place.example";
    localStorage.setItem(key, JSON.stringify({ block: "body", offset: 4 }));
    const stage = document.createElement("div");
    stage.dataset.workScroll = "";
    const dom = document.createElement("div");
    stage.append(dom);
    document.body.append(stage);
    const root = createRoot(document.createElement("div"));
    const coordsAtPos = vi.fn(() => ({ top: 100, bottom: 116 }));
    const focus = vi.fn();
    const setTextSelection = vi.fn();
    const chain = { focus, setTextSelection, scrollIntoView: () => chain, run: () => true };
    focus.mockReturnValue(chain);
    setTextSelection.mockReturnValue(chain);
    let state = EditorState.create({ doc });
    const dispatch = vi.fn((tr: typeof state.tr) => { state = state.apply(tr); });
    const editor = {
      get state() { return state; },
      view: { dom, coordsAtPos, dispatch }, isEditable: true, isFocused: false, chain: () => chain,
      on: () => {}, off: () => {},
    };
    let resume = () => false;
    function Fixture() {
      resume = useLastEdit(editor as unknown as Editor, "example", true);
      return null;
    }
    try {
      flushSync(() => root.render(createElement(Fixture)));
      if (change === "before jump") claimDevice(BOR);
      if (change === "missing") localStorage.removeItem(DEVICE_OWNER_KEY);
      vi.advanceTimersToNextFrame();
      const same = change === "same owner";
      expect(dispatch).toHaveBeenCalledTimes(same || change === "while following" ? 1 : 0);
      if (change === "while following") {
        claimDevice(BOR);
        window.dispatchEvent(new StorageEvent("storage"));
        claimDevice(ANA); // Restoring the original account must not reactivate this pending scroll.
      }
      vi.advanceTimersToNextFrame();
      expect(coordsAtPos).toHaveBeenCalledTimes(same ? 1 : 0);
      expect(resume()).toBe(same);
      expect(focus).toHaveBeenCalledTimes(same ? 1 : 0);
      if (same) {
        expect(setTextSelection).toHaveBeenCalledWith(5);
        // The user can invoke the command before the other tab's storage event arrives.
        claimDevice(BOR);
        expect(resume()).toBe(false);
        expect(focus).toHaveBeenCalledOnce();
      }
    } finally {
      flushSync(() => root.unmount());
      stage.remove();
      sessionStorage.clear();
      localStorage.clear();
      vi.useRealTimers();
    }
  },
);
