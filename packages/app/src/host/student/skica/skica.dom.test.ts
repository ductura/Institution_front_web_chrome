// @vitest-environment jsdom
// The skice of "Moji zadaci" (use-skice) and the editor: local only (no fetch), no Mentor and no predaja in the editor, and a
// save that did not succeed is said on the page while the text stays in the editor.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SkicaEditor } from "./SkicaEditor";
import { asFindReplace } from "../../../../../editor-core/src/editor/source";
import { notePagePerson } from "../../../../../../src/client/page-person";
import { HostContext, type HostValue } from "../../context";
import { NewSkica } from "./SkicaPage";
import { useSkice, useSkiceOf, type Skice } from "./use-skice";
import type { SaveResult, SkicaDoc, SkicaStore } from "./store.ts";
import { skicaText as t } from "./messages.hr";
import { requestPregledView } from "../../editor/right/pregled-view";
import { textFixesMessagesHr as fixText } from "../../../../../../src/components/editor/text-fixes/messages.hr";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined, push: () => undefined }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(async () => { await act(async () => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

// jsdom has no modal dialog: open and close by the attribute.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
// The editor's frame asks for the window's width; jsdom has none, so it is a wide window.
window.matchMedia ??= ((media: string) => ({ media, matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

/** The store's behaviour in memory (the real one is covered in skica.test.ts); `answer` makes the next saves fail. */
function memory() {
  const docs = new Map<string, SkicaDoc>();
  const own = { answer: null as SaveResult | null, refuse: false, docs };
  const store = {
    list: async () => [...docs.values()],
    read: async (id: string) => docs.get(id) ?? null,
    create: async (now: number, title = "", text: string | null = null) => {
      if (own.refuse) return { kind: "full" as const };
      const id = `s${docs.size + 1}`;
      docs.set(id, { id, title, text, updatedAt: now, rev: 0 });
      return { kind: "created" as const, id };
    },
    save: async (id: string, content: { title: string; text: string }, rev: number, now: number) => {
      if (own.answer) return own.answer;
      docs.set(id, { id, ...content, updatedAt: now, rev: rev + 1 });
      return { kind: "saved" as const, rev: rev + 1 };
    },
    keepBefore: async (id: string, before: string) => {
      const found = docs.get(id);
      if (found) docs.set(id, { ...found, before });
      return Boolean(found);
    },
    remove: async (id: string) => { docs.delete(id); },
  } as unknown as SkicaStore;
  return Object.assign(own, { store });
}

async function mount(node: ReturnType<typeof h>) {
  const host = document.createElement("main");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(node); });
  return host;
}
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name)!;
const press = (name: string) => act(async () => { button(name).click(); });
const noFetch = () => { const spy = vi.fn(); vi.stubGlobal("fetch", spy); return spy; };

const titleOf = (host: HTMLElement) => host.querySelector<HTMLTextAreaElement>("[data-work-title] textarea")!;
async function retitle(host: HTMLElement, value: string) {
  const input = titleOf(host);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { window.dispatchEvent(new Event("pagehide")); });
}

/** What the page is given; the list itself, its deletion with a confirmation included, is home/TaskDesk.list.dom.test.ts. */
async function skiceOf(store: SkicaStore) {
  const seen: { now: Skice } = { now: { items: [], problem: null, remove: async () => false } };
  function Probe() { seen.now = useSkiceOf(store); return null; }
  await mount(h(Probe));
  return seen;
}
const paragraph = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

describe("the skice of the page", () => {
  it("come with their words and text and are deleted, without a request", async () => {
    const fetchSpy = noFetch();
    const { store, docs } = memory();
    await store.create(1_700_000_000_000, "Moja skica", paragraph("Prva moja rečenica"));
    await store.create(1_700_000_000_001);
    const seen = await skiceOf(store);
    expect(seen.now.items.map((one) => [one.title, one.words, one.blocks.length])).toEqual([["Moja skica", 3, 1], ["", 0, 0]]);
    await act(async () => { expect(await seen.now.remove("s1")).toBe(true); });
    expect(seen.now.items.map((one) => one.id)).toEqual(["s2"]);
    expect([...docs.keys()]).toEqual(["s2"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("say when the storage cannot be read, and when a skica could not be deleted", async () => {
    const blocked = await skiceOf({ list: () => Promise.reject(new Error("blocked")) } as unknown as SkicaStore);
    expect(blocked.now).toMatchObject({ items: [], problem: t.unavailable });
    const { store } = memory();
    await store.create(1, "Moja skica");
    store.remove = () => Promise.reject(new Error("blocked"));
    const seen = await skiceOf(store);
    await act(async () => { expect(await seen.now.remove("s1")).toBe(false); });
    expect(seen.now.problem).toBe(t.removeFailed);
    expect(seen.now.items).toHaveLength(1);
  });

  it("use the person the shell already read, without reading the session again", async () => {
    const fetchSpy = noFetch();
    notePagePerson("a".repeat(64));
    const value = { base: "/aplikacija", role: "student", institution: null } as unknown as HostValue;
    let seen: Skice | null = null;
    function Probe() { seen = useSkice(); return null; }
    await mount(h(HostContext.Provider, { value }, h(Probe)));
    await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
    // jsdom has no IndexedDB: that the store said so means it was opened, and so that the person was known.
    expect(seen).toMatchObject({ items: [], problem: t.unavailable });
    expect(fetchSpy.mock.calls.map(([url]) => new URL(String(url)).pathname)).not.toContain("/api/v1/me");
    notePagePerson(null);
  });
});

describe("skica editor", () => {
  const open = (store: SkicaStore, onOpen = (_id: string) => undefined as void) =>
    mount(h(SkicaEditor, { store, id: "s1", base: "/aplikacija", onOpen }));

  it("opens a skica with no Mentor, no predaja and no request, and says the history is not recorded", async () => {
    const fetchSpy = noFetch();
    const { store } = memory();
    await store.create(1);
    const host = await open(store);
    expect(host.querySelector('[role="textbox"]')).not.toBeNull();
    expect(host.textContent).toContain(t.localNote);
    expect(host.textContent).toContain(t.historyNote);
    expect(host.textContent?.toLowerCase()).not.toMatch(/mentor|predaj/);
    // "Svi alati" offers nothing of an assignment's work either.
    await act(async () => { host.querySelector<HTMLElement>("[data-command-trigger]")!.click(); });
    const tools = () => [...document.querySelectorAll("dialog[open]")].map((d) => d.textContent).join("\n");
    await vi.waitFor(async () => { await act(async () => undefined); expect(tools()).toContain("Novi rad"); });
    expect(tools()).not.toMatch(/mentor|predaj|povijest|komentir/i);
    // The frame reads the person's display settings; nothing of the skica is sent.
    for (const [input, init] of fetchSpy.mock.calls as unknown as [string | URL | Request, RequestInit?][]) {
      const request = input instanceof Request ? input : new Request(input, init);
      expect([request.method, new URL(request.url).pathname]).toEqual(["GET", "/api/v1/settings/personal"]);
    }
  });

  it("saves on leaving the page and shows the saved text when opened again", async () => {
    const { store, docs } = memory();
    await store.create(1, "", JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledni tekst" }] }] }));
    const host = await open(store);
    await retitle(host, "Ogledni naslov");
    expect(docs.get("s1")).toMatchObject({ title: "Ogledni naslov", rev: 1 });
    await act(async () => root?.unmount());
    const again = await open(store);
    expect(titleOf(again).value).toBe("Ogledni naslov");
    expect(again.querySelector('[role="textbox"]')!.textContent).toBe("Ogledni tekst");
  });

  it("a refused save is said on the page, the text stays, leaving asks, and a retry clears it", async () => {
    const own = memory();
    await own.store.create(1);
    const host = await open(own.store);
    own.answer = { kind: "full" };
    await retitle(host, "Nespremljeno");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.full);
    expect(titleOf(host).value).toBe("Nespremljeno");
    const leaving = new Event("beforeunload", { cancelable: true });
    await act(async () => { window.dispatchEvent(leaving); });
    expect(leaving.defaultPrevented).toBe(true);
    own.answer = null;
    await press(t.retry);
    expect(host.querySelector("[data-skica-problem]")).toBeNull();
    expect(host.textContent).toContain(t.saved);
    expect(own.docs.get("s1")?.title).toBe("Nespremljeno");
  });

  it("two tabs: a conflict keeps this text and saves it only as a new skica", async () => {
    const own = memory();
    await own.store.create(1, "Prvi");
    const opened: string[] = [];
    const host = await open(own.store, (id) => { opened.push(id); });
    own.answer = { kind: "conflict" };
    await retitle(host, "Drugi");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.conflict);
    await press(t.saveAsNew);
    expect(opened).toEqual(["s2"]);
    expect([...own.docs.values()].map((d) => d.title)).toEqual(["Prvi", "Drugi"]);
  });

  it("a change of many places keeps the text before it, and Vrati brings it back without a request", async () => {
    const own = memory();
    await own.store.create(1, "", paragraph("jedan dva"));
    const host = await open(own.store);
    const fetchSpy = noFetch();
    const sheet = () => host.querySelector<HTMLElement & { editor: Editor }>('[role="textbox"]')!;
    const { editor } = sheet();
    // One place only, as a replace of one match: nothing is kept.
    await act(async () => { editor.view.dispatch(asFindReplace(editor.state.tr.insertText("tri", 1, 6))); });
    expect(host.querySelector("[data-skica-before]")).toBeNull();
    await act(async () => { editor.view.dispatch(asFindReplace(editor.state.tr.insertText("pet", 5, 8).insertText("šest", 1, 4))); });
    expect(sheet().textContent).toBe("šest pet");
    expect(host.textContent).toContain(t.beforeKept);
    expect(JSON.stringify(own.docs.get("s1")?.before)).toContain("tri dva");
    await press(t.restore);
    expect(sheet().textContent).toBe("tri dva");
    expect(host.textContent).toContain(t.restored);
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(own.docs.get("s1")?.text).toContain("tri dva");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("one fix from the checks keeps the text before it, and Vrati brings it back", async () => {
    const own = memory();
    await own.store.create(1, "", paragraph("jedan  dva"));
    const host = await open(own.store);
    const sheet = () => host.querySelector<HTMLElement & { editor: Editor }>('[role="textbox"]')!;
    await act(async () => { requestPregledView("provjere"); });
    await vi.waitFor(() => { expect(button(fixText.fixOne)).toBeDefined(); });
    await press(fixText.fixOne);
    expect(sheet().textContent).toBe("jedan dva");
    expect(host.textContent).toContain(t.beforeKept);
    expect(own.docs.get("s1")?.before).toContain("jedan  dva");
    await press(t.restore);
    expect(sheet().textContent).toBe("jedan  dva");
  });

  it("says when the device did not keep the copy, and still brings the text back", async () => {
    const own = memory();
    await own.store.create(1, "", paragraph("jedan dva"));
    own.store.keepBefore = async () => false;
    const host = await open(own.store);
    const sheet = () => host.querySelector<HTMLElement & { editor: Editor }>('[role="textbox"]')!;
    const { editor } = sheet();
    await act(async () => { editor.view.dispatch(asFindReplace(editor.state.tr.insertText("četiri", 7, 10).insertText("tri", 1, 6))); });
    expect(host.textContent).toContain(t.beforeUnstored);
    await press(t.restore);
    expect(sheet().textContent).toBe("jedan dva");
  });

  it("opening a skica is no edit: nothing is saved until something is typed", async () => {
    const own = memory();
    await own.store.create(1, "Prvi");
    const save = vi.spyOn(own.store, "save");
    const host = await open(own.store);
    // The editor gives its blocks ids in a later task.
    await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(host.querySelector("[data-skica-state]")?.getAttribute("data-skica-state")).toBe("saved");
    expect(save).not.toHaveBeenCalled();
  });

  it("two tabs: coming back with nothing unsaved shows the other tab's newer text", async () => {
    const own = memory();
    await own.store.create(1, "Prvi");
    const host = await open(own.store);
    await own.store.save("s1", { title: "Noviji", text: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Iz druge kartice" }] }] }) }, 0, 2);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    // The other tab's text is read first, which can outlast one act.
    await vi.waitFor(async () => { await act(async () => undefined); expect(titleOf(host).value).toBe("Noviji"); });
    expect(host.querySelector('[role="textbox"]')!.textContent).toBe("Iz druge kartice");
    expect(own.docs.get("s1")?.rev).toBe(1);
  });

  it("says so when the skica is not on this device", async () => {
    const host = await open(memory().store);
    expect(host.textContent).toContain(t.notFound);
  });
});

describe("new skica address", () => {
  it("starts one skica and opens it, or says why it cannot", async () => {
    const own = memory();
    const onOpen = vi.fn();
    await mount(h(NewSkica, { store: own.store, onOpen }));
    expect(own.docs.size).toBe(1);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith("s1");
    await act(async () => root?.unmount());
    own.refuse = true;
    const host = await mount(h(NewSkica, { store: own.store, onOpen }));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.createFailed);
  });
});
