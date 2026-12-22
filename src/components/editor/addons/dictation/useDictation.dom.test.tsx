// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Heard, Offered } from "@/client/dictation";
import { createEditorExtensions } from "@/editor";

import { addonsMessages as t } from "../messages.hr";
import { dictationRunning } from "./running";
import { useDictation, type DictationAction } from "./useDictation";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let editor: Editor | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  editor?.destroy();
  editor = null;
  Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  localStorage.clear();
  expect(dictationRunning()).toBeNull();
});

const WORK = "izmisljeni-rad-0001";

async function mount(offers: Offered[], heard: Heard = { kind: "text", text: "Izgovorena rečenica." }, supported = true) {
  editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensions(), content: "<p>Uvod.</p>" });
  editor.commands.setTextSelection(6);
  const close = vi.fn();
  const said: string[] = [];
  const offered = vi.fn(async () => offers.shift() ?? "no");
  let feed: (sound: Float32Array) => void = () => undefined;
  let action: DictationAction | null = null;
  const options = {
    makePort: () => ({ offered, hear: async () => heard }),
    microphone: async (onSound: (sound: Float32Array) => void) => { feed = onSound; return { rate: 16_000, close }; },
    supported: () => supported,
    say: (message: string) => { said.push(message); },
  };
  function Probe({ documentId, writable }: { documentId?: string; writable: boolean }) {
    action = useDictation({ editor, documentId, writable, ...options });
    return null;
  }
  const host = document.createElement("div");
  root = createRoot(host);
  const show = (props: { documentId?: string; writable: boolean }) => act(async () => root!.render(<Probe {...props} />));
  await show({ documentId: WORK, writable: true });
  const speak = () => act(async () => {
    feed(Float32Array.from({ length: 48_000 }, (_, i) => 0.2 * Math.sin(i / 12)));
    feed(new Float32Array(16_000));
  });
  return { action: () => action, toggle: () => act(async () => action!.toggle()), show, speak, close, said, offered };
}

describe("useDictation", () => {
  it("offers nothing while the server says dictation is not available, nor in a browser without a microphone", async () => {
    const off = await mount(["no"]);
    expect(off.offered).toHaveBeenCalledTimes(1);
    expect(off.action()).toBeNull();
    await act(async () => root?.unmount());
    const mute = await mount(["yes"], undefined, false);
    expect(mute.offered).not.toHaveBeenCalled();
    expect(mute.action()).toBeNull();
  });

  it("writes what is said at the cursor, and its label, notice and message say the microphone is on", async () => {
    const m = await mount(["yes"]);
    expect(m.action()).toMatchObject({ label: t.dictate, disabled: false });
    await m.toggle();
    expect(m.action()!.label).toBe(t.dictateStop);
    expect(dictationRunning()).not.toBeNull();
    expect(m.said).toEqual([t.dictating]);
    await m.speak();
    expect(editor!.getText()).toBe("Uvod. Izgovorena rečenica. ");
    await act(async () => dictationRunning()!());
    expect(m.close).toHaveBeenCalledTimes(1);
    expect(m.action()!.label).toBe(t.dictate);
    expect(m.said).toEqual([t.dictating]);
    expect(m.offered).toHaveBeenCalledTimes(1);
  });

  it("goes away when the server says unavailable in the middle of a dictation", async () => {
    const m = await mount(["yes"], { kind: "unavailable" });
    await m.toggle();
    await m.speak();
    expect(m.close).toHaveBeenCalledTimes(1);
    expect(m.action()).toBeNull();
    expect(m.said.at(-1)).toBe(t.dictationEnd.unavailable);
    expect(editor!.getText()).toBe("Uvod.");
  });

  it("turns the microphone off when the part of the page or the page itself closes", async () => {
    const unmounted = await mount(["yes"]);
    await unmounted.toggle();
    await act(async () => root!.unmount());
    expect(unmounted.close).toHaveBeenCalledTimes(1);
    const left = await mount(["yes"]);
    await left.toggle();
    await act(async () => { window.dispatchEvent(new Event("pagehide")); });
    expect(left.close).toHaveBeenCalledTimes(1);
    expect(left.said).toEqual([t.dictating]);
  });

  it("turns the microphone off when the connection is lost, and asks again only for what had no answer", async () => {
    const m = await mount(["yes"]);
    await m.toggle();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    await act(async () => { window.dispatchEvent(new Event("offline")); });
    expect(m.close).toHaveBeenCalledTimes(1);
    expect(m.said.at(-1)).toBe(t.dictationEnd.offline);
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(m.offered).toHaveBeenCalledTimes(1);
    expect(m.action()!.label).toBe(t.dictate);
  });

  it("asks again when the network is back after a question that got no answer", async () => {
    const m = await mount(["unknown", "yes"]);
    expect(m.action()).toBeNull();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    await act(async () => { window.dispatchEvent(new Event("offline")); });
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(m.offered).toHaveBeenCalledTimes(2);
    expect(m.action()).not.toBeNull();
  });

  it("turns the microphone off at a sign-out in this browser", async () => {
    localStorage.setItem("ductus-session-current", JSON.stringify({ tag: "t".repeat(64), at: 1 }));
    const m = await mount(["yes"]);
    await m.toggle();
    expect(m.close).not.toHaveBeenCalled();
    localStorage.setItem("ductus-session-ended", JSON.stringify(["t".repeat(64)]));
    await act(async () => { window.dispatchEvent(new Event("storage")); });
    expect(m.close).toHaveBeenCalledTimes(1);
  });

  it("turns the microphone off when the work stops taking changes or another work opens", async () => {
    const locked = await mount(["yes"]);
    await locked.toggle();
    editor!.setEditable(false);
    await locked.show({ documentId: WORK, writable: false });
    expect(locked.close).toHaveBeenCalledTimes(1);
    expect(locked.action()).toBeNull();
    await act(async () => root!.unmount());
    const other = await mount(["yes", "no"]);
    await other.toggle();
    await other.show({ documentId: "drugi-rad-0002", writable: true });
    expect(other.close).toHaveBeenCalledTimes(1);
    expect(other.action()).toBeNull();
  });
});
