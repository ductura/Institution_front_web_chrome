// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, expect, it, vi } from "vitest";
import type { SlideBlock, SlidesDocument } from "../../../../../editor-core/src/slides/model";
import { slidesRevisionZeroDocument } from "../../../../../editor-core/src/slides/model";
import * as editor from "./editor-model";
import { SlidesWork } from "./SlidesWork";
import { slidesSyncText } from "../sync/messages.hr";

const offer = vi.fn(), resolve = vi.fn(), onSteps = vi.fn();
let undelivered = true;
const initial = slidesRevisionZeroDocument();
initial.slides[0]!.notes = "Početak";
vi.mock("../sync/use-slides-session", () => ({
  useSlidesSession: () => ({ phase: "ready", snapshot: { undelivered }, document: initial, onSteps, offer, resolve }),
}));
vi.mock("../../../../../../src/components/editor/EditorPage", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("../export/SlidesExport", () => ({ default: () => null }));
vi.mock("../../shared/revision-playback/SavedVersions", () => ({ SavedVersions: () => null }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
});

const deck = (block: SlideBlock): SlidesDocument => ({
  documentKind: "slides", schemaVersion: 1, slides: [{ id: "slide", layout: "titleContent", blocks: [block] }],
});
const common = { id: "block", slot: "body" as const };
it("distinguishes heading, paragraph and list entries with identical flattened text before any decision", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const mine = deck({ ...common, type: "heading", text: "A" });
  const server = deck({ ...common, type: "paragraph", text: "A" });
  mine.slides[0]!.blocks.push({ ...common, id: "list", type: "list", items: ["A", "B"] });
  server.slides[0]!.blocks.push({ ...common, id: "list", type: "list", items: ["A • B"] });
  offer.mockResolvedValue({ mine, server, revision: 0, head: null });
  try {
    await act(async () => root.render(createElement(SlidesWork, { unreadable: false, assignmentId: "work", course: null,
      title: null, topBar: null, length: undefined, onRetry: vi.fn() })));
    expect(offer).not.toHaveBeenCalled();
    await act(async () => host.querySelector<HTMLButtonElement>(".editor-conflict")!.click());
    expect(document.body.textContent).not.toContain(slidesSyncText.undelivered.equal);
    expect(document.querySelector("ins")?.textContent).toContain("Naslov");
    expect(document.querySelector("del")?.textContent).toContain("Odlomak");
    expect(document.querySelector("ins")?.textContent).toContain("1. A\n2. B");
    expect(document.querySelector("del")?.textContent).toContain("1. A • B");
    expect(resolve).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("waits for the last notes before comparing, then keeps the editor locked through the decision", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let release!: () => void;
  const wait = new Promise<void>((done) => { release = done; });
  const setNotes = editor.setNotes;
  const delayed = vi.spyOn(editor, "setNotes").mockImplementationOnce(async (...args) => {
    await wait;
    return setNotes(...args);
  });
  let current = initial;
  onSteps.mockImplementation((_steps, after) => { current = after; });
  offer.mockClear().mockImplementation(async () => ({ mine: current, server: initial, revision: 0, head: null }));
  let finish!: () => void;
  resolve.mockImplementation(() => new Promise((done) => { finish = () => done({ kind: "unavailable" }); }));
  try {
    await act(async () => root.render(createElement(SlidesWork, { unreadable: false, assignmentId: "work", course: null,
      title: null, topBar: null, length: undefined, onRetry: vi.fn() })));
    const label = Array.from(host.querySelectorAll("label")).find((item) => item.textContent === "Bilješke govornika")!;
    const notes = document.getElementById(label.htmlFor)!;
    const type = (text: string) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(notes, text);
      notes.dispatchEvent(new Event("input", { bubbles: true }));
    };
    await act(async () => type("Početak i dopuna"));
    expect(delayed).toHaveBeenCalledOnce();
    await act(async () => host.querySelector<HTMLButtonElement>(".editor-conflict")!.click());
    expect(offer).not.toHaveBeenCalled();
    await act(async () => {
      release();
      await vi.waitFor(() => expect(offer).toHaveBeenCalledOnce());
    });
    expect(current.slides[0]?.notes).toBe("Početak i dopuna");
    expect(document.querySelector("ins")?.textContent).toContain("Početak i dopuna");
    const choose = Array.from(document.querySelectorAll("dialog button")).find(b => b.textContent?.includes(slidesSyncText.undelivered.keepMine));
    await act(async () => (choose as HTMLButtonElement).click());
    expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ mine: current }), "mine");
    expect(notes.closest("[inert]")).not.toBeNull();
    await act(async () => { notes.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true })); });
    expect(onSteps).toHaveBeenCalledOnce();
    await act(async () => finish());
    await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(notes.closest("[inert]")).toBeNull();
    await act(async () => type("Dopuna nakon povratka"));
    await vi.waitFor(() => expect(current.slides[0]?.notes).toBe("Dopuna nakon povratka"));
  } finally {
    release();
    delayed.mockRestore();
    act(() => root.unmount());
    host.remove();
  }
});

it("resumes editing when the refusal clears during the comparison", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = () => act(async () => root.render(createElement(SlidesWork, { unreadable: false, assignmentId: "work", course: null,
    title: null, topBar: null, length: undefined, onRetry: vi.fn() })));
  offer.mockResolvedValue({ mine: initial, server: initial, revision: 0, head: null });
  try {
    await render();
    await act(async () => host.querySelector<HTMLButtonElement>(".editor-conflict")!.click());
    expect(host.querySelector("[inert]")).not.toBeNull();
    undelivered = false;
    await render();
    expect(host.querySelector("[inert]")).toBeNull();
    expect(document.querySelector("dialog")).toBeNull();
  } finally {
    undelivered = true;
    act(() => root.unmount());
    host.remove();
  }
});
