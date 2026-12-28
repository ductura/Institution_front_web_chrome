// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { notePagePerson } from "@/client/page-person";
import { useElementNotes } from "./ElementTools";
import { FloatingDesk } from "./FloatingDesk";
import { PersonalMedia } from "./PersonalMedia";
import { privateStorage } from "./private-storage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("separates namesakes in a mounted shell and never adopts unowned notes or images", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const storage = "ductura.student.background.v1.student.same";
  const first = "a".repeat(64);
  const second = "b".repeat(64);
  const photo = () => document.documentElement.style.getPropertyValue("--personal-photo");
  const field = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Brza bilješka"]');
  const seed = (key: string, value: string) => {
    localStorage.setItem(key + ".widgets", JSON.stringify({ notes: { x: 10, y: 15 } }));
    localStorage.setItem(key + ".widgets.note", value);
    localStorage.setItem(key + ".personalMedia.image", JSON.stringify({ name: value, url: "data:image/jpeg;base64,QUJD" }));
  };
  try {
    seed(storage, "legacy.jpg");
    seed(privateStorage(storage, first), "first.jpg");
    act(() => root.render(h("div", {}, h(FloatingDesk, { storage, windows: true }),
      h(PersonalMedia, { storage, runtime: true }), h(PersonalMedia, { storage }))));
    expect(field()).toBeNull();
    expect(photo()).toBe("");
    act(() => notePagePerson(first));
    expect(field()?.value).toBe("first.jpg");
    expect(host.textContent).toContain("first.jpg");
    expect(photo()).toContain("QUJD");
    act(() => notePagePerson(second));
    expect(field()).toBeNull();
    expect(host.textContent).not.toContain("first.jpg");
    expect(host.textContent).not.toContain("legacy.jpg");
    expect(photo()).toBe("");
    act(() => notePagePerson(first));
    expect(field()?.value).toBe("first.jpg");
    act(() => notePagePerson(null));
    expect(field()).toBeNull();
    expect(photo()).toBe("");
  } finally {
    act(() => root.unmount());
    notePagePerson(null);
    localStorage.clear();
  }
});

it("keeps notes on screen separate across account changes and sign-out", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const scope = "a".repeat(64);
  function Notes() {
    const { notes, write } = useElementNotes("example.elementNotes", "screen");
    return h("button", { onClick: () => write(["a"], "Private note") }, notes[0]?.text);
  }
  try {
    localStorage.setItem("example.elementNotes", JSON.stringify([{ ids: ["a"], text: "legacy" }]));
    act(() => root.render(h(Notes)));
    expect(host.textContent).toBe("");
    act(() => notePagePerson(scope));
    act(() => host.querySelector("button")!.click());
    expect(host.textContent).toBe("Private note");
    act(() => notePagePerson("b".repeat(64)));
    expect(host.textContent).toBe("");
    act(() => notePagePerson(scope));
    expect(host.textContent).toBe("Private note");
    act(() => notePagePerson(null));
    expect(host.textContent).toBe("");
  } finally {
    act(() => root.unmount());
    notePagePerson(null);
    localStorage.clear();
  }
});
