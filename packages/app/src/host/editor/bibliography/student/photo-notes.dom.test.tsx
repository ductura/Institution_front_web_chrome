// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhotoNotes } from "./PhotoNotes";
import { photoNotesHr as t } from "./photo-messages.hr";
import type { PhotoNote, PhotoStore } from "./photo-store";

function fakeStore(): PhotoStore {
  const rows = new Map<string, PhotoNote>();
  return {
    list: async (documentId) => [...rows.values()].filter((n) => n.documentId === documentId),
    put: async (n) => { rows.set(n.id, n); },
    remove: async (id) => { rows.delete(id); },
  };
}
let host: HTMLElement;
let root: Root;
const mount = async (store: PhotoStore) => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(<PhotoNotes documentId="d1" store={store} />));
};
const unmount = () => { act(() => root.unmount()); host.remove(); };
const click = (name: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!.click());
const add = (note: string, file = new File(["x"], "ploca.jpg", { type: "image/jpeg" })) => act(async () => {
  const [text] = host.querySelectorAll("input");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(text, note);
  text!.dispatchEvent(new Event("input", { bubbles: true }));
  await Promise.resolve();
  Object.defineProperty(host.querySelector('input[type="file"]')!, "files", { configurable: true, value: [file] });
  host.querySelector('input[type="file"]')!.dispatchEvent(new Event("change", { bubbles: true }));
});

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
afterEach(() => { unmount(); vi.unstubAllGlobals(); });

describe("PhotoNotes", () => {
  it("keeps an added photo as an open task after a reload, then closes it", async () => {
    const store = fakeStore();
    await mount(store);
    await add("Prepisati s ploče");
    expect(host.textContent).toContain("Prepisati s ploče");
    expect(host.textContent).toContain(t.open(1));
    unmount();

    await mount(store);
    expect(host.textContent).toContain(t.open(1));
    await click(t.done);
    expect(host.textContent).toContain(t.doneList(1));
    expect(host.textContent).toContain(t.open(0));
    expect((await store.list("d1"))[0]?.done).toBe(true);
  });

  it("refuses a file that is not an image and reports a failed save", async () => {
    const store = fakeStore();
    await mount({ ...store, put: () => Promise.reject(new Error("quota")) });
    await add("a", new File(["x"], "a.txt", { type: "text/plain" }));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.notImage);
    await add("b");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.failed);
    expect(await store.list("d1")).toEqual([]);
  });

  it("does not show another document's photos", async () => {
    const store = fakeStore();
    await store.put({ id: "1", documentId: "d2", at: "2026-01-01T00:00:00Z", image: new Blob(), note: "tuđa", done: false });
    await mount(store);
    expect(host.textContent).toContain(t.open(0));
    expect(host.textContent).not.toContain("tuđa");
  });
});
