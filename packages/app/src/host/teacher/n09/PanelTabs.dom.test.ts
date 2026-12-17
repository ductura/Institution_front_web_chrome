// @vitest-environment jsdom
import { createElement, useState } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useBookmarks } from "./bookmarks";
import { Panel, type PanelProps } from "./Panel";
import { panelMessages as pm } from "./panel.messages.hr";
import type { Histories } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const changes = [
  { index: 1, kind: "insert", source: "editor", blockIds: ["a"], segment: 0 },
  { index: 2, kind: "insert", source: "paste", blockIds: ["a"], segment: 0 },
] as unknown as PanelProps["changes"];
const histories: Histories = new Map([
  ["a", [
    { entry: "change", index: 1, kind: "insert", source: "editor", before: "", after: "ab", removed: "", inserted: "ab" },
    { entry: "change", index: 2, kind: "insert", source: "paste", before: "ab", after: "ab cd", removed: "", inserted: " cd" },
  ]],
] as never);

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function Host({ onJump, current = 2 }: { onJump: (i: number) => void; current?: number | null }) {
  const bookmarks = useBookmarks();
  const [peek, setPeek] = useState(false);
  return createElement(Panel, {
    facts: null, here: [], canContinue: false, onContinue: () => {}, goRef: { current: null },
    current, changes, histories, gaps: [], spans: [], session: null, onlySession: null, playing: false,
    ordinalAt: () => 1, peek, onPeek: setPeek, onJump, onRepeat: () => {}, onJumpSession: () => {}, onPlaySession: () => {}, bookmarks,
  });
}

function mount(onJump = vi.fn(), current: number | null = 2) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(createElement(Host, { onJump, current })));
  return { host, onJump };
}
const tabs = () => Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
const press = (el: Element, key: string) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });

describe("the panel tabs", () => {
  it("shows four tabs with their counts and the first one selected", () => {
    mount();
    expect(tabs().map((t) => t.textContent)).toEqual([`${pm.tabChanges}2`, `${pm.tabWords}2`, `${pm.tabSessions}0`, `${pm.tabBookmarks}0`]);
    expect(tabs()[0]!.getAttribute("aria-selected")).toBe("true");
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(document.querySelector('[role="tabpanel"]')).not.toBeNull();
  });

  it("moves between tabs with the arrow keys, Home and End", () => {
    mount();
    press(tabs()[0]!, "ArrowRight");
    expect(tabs()[1]!.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs()[1]);
    press(tabs()[1]!, "End");
    expect(tabs()[3]!.getAttribute("aria-selected")).toBe("true");
    press(tabs()[3]!, "ArrowRight");
    expect(tabs()[0]!.getAttribute("aria-selected")).toBe("true");
    press(tabs()[0]!, "ArrowLeft");
    expect(tabs()[3]!.getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the tablist keys from reaching the replay's key map behind the panel", () => {
    mount();
    const seen = vi.fn();
    document.body.addEventListener("keydown", seen);
    for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) press(tabs()[0]!, key);
    document.body.removeEventListener("keydown", seen);
    expect(seen).not.toHaveBeenCalled();
  });

  it("opens the current change with its diff and a before and after toggle for a paste", () => {
    mount();
    const toggle = document.querySelector<HTMLButtonElement>(`button[aria-label="${pm.beforeLabel}"]`)!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => toggle.click());
    expect(document.querySelector(`button[aria-label="${pm.afterLabel}"]`)!.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(`button[aria-label="${pm.repeatLabel}"]`)).not.toBeNull();
    expect(document.body.textContent).not.toContain("·");
  });

  it("jumps to a change when its entry is clicked", () => {
    const { onJump } = mount();
    act(() => document.querySelector<HTMLButtonElement>('button[aria-description^="' + pm.kindType + '"]')!.click());
    expect(onJump).toHaveBeenCalledWith(1);
  });

  it("lists words and jumps to the change that wrote one", () => {
    const { onJump } = mount();
    act(() => tabs()[1]!.click());
    const word = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tabpanel"] button')).find((b) => b.textContent === "cd")!;
    act(() => word.click());
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("says that nothing is bookmarked, then adds and removes a bookmark", () => {
    mount();
    act(() => tabs()[3]!.click());
    expect(document.body.textContent).toContain(pm.bookmarksEmptyTitle);
    const add = document.querySelector<HTMLButtonElement>(`button[aria-label="${pm.addBookmark}"]`)!;
    act(() => add.click());
    expect(tabs()[3]!.textContent).toBe(`${pm.tabBookmarks}1`);
    expect(document.body.textContent).not.toContain(pm.bookmarksEmptyTitle);
    act(() => document.querySelector<HTMLButtonElement>(`button[aria-label="${pm.removeBookmarkN(2)}"]`)!.click());
    expect(tabs()[3]!.textContent).toBe(`${pm.tabBookmarks}0`);
  });

  it("turns the add button off before the first change", () => {
    mount(vi.fn(), null);
    expect(document.querySelector<HTMLButtonElement>(`button[aria-label="${pm.addBookmark}"]`)!.disabled).toBe(true);
  });
});
