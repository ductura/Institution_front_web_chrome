// @vitest-environment jsdom
import type { Editor } from "@tiptap/core";
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { claimDevice } from "@/client/device-forget";
import { elsewhereOf } from "./elsewhere";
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

function openBrowser(unsent?: () => boolean, text = doc) {
  const stage = document.createElement("div");
  stage.setAttribute("data-work-scroll", "");
  const dom = document.createElement("div");
  stage.append(dom);
  document.body.append(stage);
  let update = () => {};
  const editor = {
    state: EditorState.create({ doc: text }), isEditable: true, isFocused: false, isDestroyed: false,
    view: {
      dom, composing: false, coordsAtPos: () => ({ top: 0, bottom: 0 }),
      dispatch: (tr: Transaction) => { editor.state = editor.state.apply(tr); },
    },
    chain: () => {
      const run = { focus: () => run, scrollIntoView: () => run, run: () => true, setTextSelection: (pos: number) => {
        editor.state = editor.state.apply(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos)));
        return run;
      } };
      return run;
    },
    on: (_name: string, fn: () => void) => { update = fn; },
    off: () => {},
  };
  function Fixture() {
    useLastEdit(editor as unknown as Editor, "example", true, unsent);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  flushSync(() => root.render(createElement(Fixture)));
  return {
    cursor: () => editor.state.selection.head,
    text: () => editor.state.doc.textContent,
    offer: () => elsewhereOf(editor),
    /** The other device's text arrives; the person has touched nothing. */
    receive: (next: typeof doc) => { editor.state = EditorState.create({ doc: next }); update(); },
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

/** This device writes at `pos`, its place reaches the server, and the browser closes. */
async function wroteHere(pos: number) {
  const here = openBrowser();
  await settle();
  here.writeAt(pos);
  await vi.advanceTimersByTimeAsync(5000);
  here.close();
  sessionStorage.clear();
}
const later = (ms: number) => new Date(Date.now() + ms).toISOString();

it("with a place of its own only offers a later one from another device, and goes there on the press", async () => {
  await wroteHere(4);
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(60_000) });

  const again = openBrowser();
  await settle();
  expect(again.cursor()).toBe(4);
  expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ block: "body", offset: 3 }));
  expect(again.offer()!.go()).toBe(true);
  expect(again.cursor()).toBe(12);
  expect(again.text()).toBe("Uvod i cilj rada");
  expect(again.offer()).toBeNull();
  again.close();
  sessionStorage.clear();

  const next = openBrowser();
  await settle();
  expect([next.cursor(), next.offer()]).toEqual([12, null]);
  next.close();
});

it("offers the same place again until it is refused, and stays put either way", async () => {
  await wroteHere(4);
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(60_000) });
  for (const refused of [false, true]) {
    const here = openBrowser();
    await settle();
    expect(here.offer()).not.toBeNull();
    if (refused) here.offer()!.stay();
    expect(here.cursor()).toBe(4);
    here.close();
    expect(here.offer()).toBeNull();
    sessionStorage.clear();
  }
  const after = openBrowser();
  await settle();
  expect([after.cursor(), after.offer()]).toEqual([4, null]);
  after.close();
});

it("offers, and does not move, when this device has changes the server does not have but no place", async () => {
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(0) });
  const here = openBrowser(() => true);
  await settle();
  expect(here.cursor()).toBe(1);
  expect(here.offer()).not.toBeNull();
  here.offer()!.go();
  expect([here.cursor(), here.text()]).toEqual([12, "Uvod i cilj rada"]);
  here.close();
});

it("offers nothing when this device wrote later, also without a connection, or once the person writes", async () => {
  await wroteHere(4);
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(60_000) });
  await vi.advanceTimersByTimeAsync(120_000);
  server.fails = true;
  await wroteHere(9);
  server.fails = false;
  const again = openBrowser();
  await settle();
  expect([again.cursor(), again.offer()]).toEqual([9, null]);
  again.close();
  sessionStorage.clear();

  Object.assign(server, { place: { block: "body", offset: 2 }, savedAt: later(60_000) });
  const open = openBrowser();
  await settle();
  expect(open.offer()).not.toBeNull();
  open.writeAt(8);
  expect([open.cursor(), open.offer()]).toEqual([8, null]);
  open.close();
  sessionStorage.clear();

  const busy = openBrowser();
  busy.writeAt(6);
  await settle();
  expect([busy.cursor(), busy.offer()]).toEqual([6, null]);
  busy.close();
});

it("offers a place in a paragraph written on the other device once that paragraph is here", async () => {
  await wroteHere(4);
  Object.assign(server, { place: { block: "new", offset: 3 }, savedAt: later(60_000) });
  const here = openBrowser();
  await settle();
  expect(here.offer()).toBeNull();
  here.receive(schema.node("doc", null, [doc.child(0), schema.node("paragraph", { nodeId: "new" }, schema.text("Dodano"))]));
  expect(here.offer()).not.toBeNull();
  here.close();
});

it("follows the other device by itself again after only reading at its place", async () => {
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(0) });
  const first = openBrowser();
  await settle();
  first.close();
  sessionStorage.clear();
  Object.assign(server, { place: { block: "body", offset: 6 }, savedAt: later(60_000) });
  const second = openBrowser();
  await settle();
  expect([second.cursor(), second.offer()]).toEqual([7, null]);
  second.close();
});

it("takes the offer away when the person signs out in another tab", async () => {
  await wroteHere(4);
  Object.assign(server, { place: { block: "body", offset: 11 }, savedAt: later(60_000) });
  const here = openBrowser();
  await settle();
  const offer = here.offer()!;
  localStorage.clear();
  window.dispatchEvent(new Event("storage"));
  expect(here.offer()).toBeNull();
  expect(offer.go()).toBe(false);
  expect(localStorage).toHaveLength(0);
  here.close();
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
