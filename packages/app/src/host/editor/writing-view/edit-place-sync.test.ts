// @vitest-environment jsdom
import type { Editor } from "@tiptap/core";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { claimDevice } from "@/client/device-forget";
import { useLastEdit } from "./last-edit";

// ED-POB-10.b: the place of the last edit travels with the person to another browser.
const server = vi.hoisted(() => ({
  place: null as { block: string; offset: number } | null,
  savedAt: null as string | null,
  puts: [] as unknown[],
  fails: false,
  saves: 0,
}));
vi.mock("@/client/api", () => ({
  browserTransport: vi.fn(),
  createApi: () => async (id: string, request: { body?: { place: { block: string; offset: number } } }) => {
    if (server.fails) throw new Error("offline");
    if (id === "work.editing-place.put") {
      server.puts.push(request.body?.place);
      server.place = request.body?.place ?? null;
      server.savedAt = `2027-01-01T00:00:0${++server.saves}Z`;
    }
    return { ok: true, status: 200, body: { place: server.place, savedAt: server.savedAt } };
  },
}));

const schema = new Schema({ nodes: {
  doc: { content: "paragraph+" }, text: {},
  paragraph: { content: "text*", attrs: { nodeId: { default: null } } },
} });
const doc = schema.node("doc", null, [schema.node("paragraph", { nodeId: "body" }, schema.text("Uvod i cilj rada"))]);
const KEY = "ductura.editor.edit-place.example";

function openBrowser() {
  const stage = document.createElement("div");
  stage.setAttribute("data-work-scroll", "");
  const dom = document.createElement("div");
  stage.append(dom);
  document.body.append(stage);
  let update = () => {};
  const editor = {
    state: EditorState.create({ doc }), isEditable: true, isFocused: false, isDestroyed: false,
    view: {
      dom, composing: false, coordsAtPos: () => ({ top: 0, bottom: 0 }),
      dispatch: (tr: Transaction) => { editor.state = editor.state.apply(tr); },
    },
    on: (_name: string, fn: () => void) => { update = fn; },
    off: () => {},
  };
  function Fixture() {
    useLastEdit(editor as unknown as Editor, "example", true);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  flushSync(() => root.render(createElement(Fixture)));
  return {
    cursor: () => editor.state.selection.head,
    writeAt: (pos: number) => {
      editor.isFocused = true;
      editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
      update();
    },
    leave: () => window.dispatchEvent(new Event("pagehide")),
    close: () => { flushSync(() => root.unmount()); stage.remove(); },
  };
}
const settle = () => vi.advanceTimersByTimeAsync(100);

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(server, { place: null, savedAt: null, puts: [], fails: false, saves: 0 });
  claimDevice("a".repeat(64));
});
afterEach(() => { vi.useRealTimers(); sessionStorage.clear(); localStorage.clear(); });

it("sends the place once the writing rests, and another browser opens there", async () => {
  const here = openBrowser();
  await settle();
  here.writeAt(6);
  expect(server.puts).toEqual([]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(server.puts).toEqual([{ block: "body", offset: 5 }]);
  here.close();
  sessionStorage.clear();
  localStorage.removeItem(KEY);
  localStorage.removeItem(KEY + ".server");

  const there = openBrowser();
  await settle();
  expect(there.cursor()).toBe(6);
  expect(server.puts).toHaveLength(1);
  there.close();
});

it("sends when the page is left, and keeps this device's own place over its own older one", async () => {
  const here = openBrowser();
  await settle();
  here.writeAt(4);
  await vi.advanceTimersByTimeAsync(1000);
  here.leave();
  await settle();
  expect(server.puts).toEqual([{ block: "body", offset: 3 }]);
  // The connection drops: the device moves on, the server still has the older place.
  server.fails = true;
  here.writeAt(9);
  await vi.advanceTimersByTimeAsync(5000);
  here.close();
  server.fails = false;
  sessionStorage.clear();

  const again = openBrowser();
  await settle();
  expect(again.cursor()).toBe(9);
  again.close();
});

it("takes a newer place from another device over the one kept here, but never over the person's own writing", async () => {
  const here = openBrowser();
  await settle();
  here.writeAt(4);
  await vi.advanceTimersByTimeAsync(5000);
  here.close();
  sessionStorage.clear();
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: "2027-01-02T00:00:00Z" });

  const again = openBrowser();
  await settle();
  expect(again.cursor()).toBe(12);
  again.close();
  sessionStorage.clear();

  Object.assign(server, { place: { block: "body", offset: 2 }, savedAt: "2027-01-03T00:00:00Z" });
  const busy = openBrowser();
  busy.writeAt(8);
  await settle();
  expect(busy.cursor()).toBe(8);
  busy.close();
});

it("removes a mark that this tab wrote before it saw the sign-out of another tab", async () => {
  const here = openBrowser();
  await settle();
  localStorage.removeItem("ductura.device-owner");
  localStorage.setItem(KEY + ".server", "{}");
  window.dispatchEvent(new Event("storage"));
  expect(localStorage.getItem(KEY + ".server")).toBeNull();
  here.close();
});

it("keeps the place of this device when the other one is in a block that is not here", async () => {
  Object.assign(server, { place: { block: "gone", offset: 1 }, savedAt: "2027-01-02T00:00:00Z" });
  localStorage.setItem(KEY, JSON.stringify({ block: "body", offset: 5 }));

  const here = openBrowser();
  await settle();
  expect(here.cursor()).toBe(6);
  expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ block: "body", offset: 5 }));
  here.close();
});
