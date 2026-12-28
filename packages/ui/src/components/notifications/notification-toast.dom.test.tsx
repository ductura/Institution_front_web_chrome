// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell, type NotificationArchive, type NotificationEntry } from "./index";
import { labels } from "./notification-labels.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The person's other tab: hears and says what the bell's channel carries. */
class Channel {
  static all = new Set<Channel>();
  static sent: { from: number; ids: string[] }[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor() { Channel.all.add(this); }
  postMessage(data: { from: number; ids: string[] }) { Channel.sent.push(data); }
  close() { Channel.all.delete(this); }
}

let root: Root;
const opened = vi.fn();
const DAY = (n: number) => `2026-11-0${n}T10:00:00Z`;
const entry = (id: string, extra: Partial<NotificationEntry> = {}): NotificationEntry => ({
  id, text: `Komentar ${id}`, when: "3. 11. 2026.", read: false, href: `/student/radni-prostor/${id}`, kind: "comment", ...extra,
});
const read = (entries: NotificationEntry[], extra: { hushed?: boolean; muted?: NotificationArchive["muted"] } = {}) => act(() => root.render(
  <NotificationBell entries={entries} unread={entries.length} status="ready" labels={labels} onOpenEntry={opened} hushed={extra.hushed}
    archive={{ archived: new Set(), snoozed: new Map(), muted: extra.muted ?? new Set(), archive: () => {}, snooze: () => {}, restore: () => {}, mute: () => {} }} />,
));
const card = () => document.querySelector<HTMLElement>("[role=status]");
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const pointer = (type: string, clientY = 0) => act(() => {
  card()!.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientY }), { pointerType: "touch" }));
});
const otherTab = (from: number, ids: string[]) => act(() => { for (const c of Channel.all) c.onmessage?.({ data: { from, ids } }); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("BroadcastChannel", Channel);
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: false, media, addEventListener: () => {}, removeEventListener: () => {} }));
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  history.replaceState(null, "", "/");
  localStorage.clear();
  Channel.sent = [];
  opened.mockClear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("which lines show a card", () => {
  it("shows nothing on the first read, then a new line once", () => {
    read([entry("a")]);
    expect(card()).toBeNull();
    read([entry("a"), entry("b")]);
    expect(card()?.textContent).toBe("Komentar b");
    wait(5000);
    wait(150);
    expect(card()).toBeNull();
    read([entry("a"), entry("b")]);
    expect(card()).toBeNull();
  });

  it("does not take a line older than the first read for news", () => {
    read([entry("a", { at: DAY(3) })]);
    read([entry("a", { at: DAY(3) }), entry("old", { at: DAY(1) })]);
    expect(card()).toBeNull();
    read([entry("a", { at: DAY(3) }), entry("new", { at: DAY(4) })]);
    expect(card()?.textContent).toBe("Komentar new");
  });

  it("says how many came when there are several, and opens the bell", () => {
    read([entry("a")]);
    read([entry("a"), entry("b"), entry("c"), entry("d")]);
    expect(card()?.textContent).toBe(labels.toastMany(3));
    expect(card()?.querySelector("a")).toBeNull();
    act(() => card()!.querySelector("button")!.click());
    expect(card()).toBeNull();
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    expect(opened).not.toHaveBeenCalled();
  });

  it("joins a line that comes while a card stands", () => {
    read([entry("a")]);
    read([entry("a"), entry("b")]);
    read([entry("a"), entry("b"), entry("c")]);
    expect(document.querySelectorAll("[role=status]")).toHaveLength(1);
    expect(card()?.textContent).toBe(labels.toastMany(2));
  });

  it("stays silent in quiet hours, for a muted kind and where the line leads, and does not catch up later", () => {
    read([entry("a")]);
    read([entry("a"), entry("b")], { hushed: true });
    expect(card()).toBeNull();
    read([entry("a"), entry("b")]);
    expect(card()).toBeNull();
    read([entry("a"), entry("b"), entry("c")], { muted: new Set(["comment"]) });
    expect(card()).toBeNull();
    history.replaceState(null, "", "/student/radni-prostor/d?komentar=1");
    read([entry("a"), entry("b"), entry("d")]);
    expect(card()).toBeNull();
  });

  it("defers optional focus notifications without dropping messages or showing deferred toasts later", () => {
    read([]);
    document.documentElement.dataset.focusQuiet="true";
    const news=entry("a",{kind:"course"});
    try {
      read([news]);
      expect(card()).toBeNull();
      read([news,entry("b",{kind:"message"})]);
      expect(card()?.textContent).toBe("Komentar b");
    } finally { delete document.documentElement.dataset.focusQuiet; }
    wait(5000);
    wait(150);
    read([news,entry("b",{kind:"message"})]);
    expect(card()).toBeNull();
  });

  it("stays silent in focused writing", () => {
    const page = document.body.appendChild(document.createElement("div"));
    page.dataset.tool = "focus";
    page.dataset.focusOn = "";
    read([entry("a")]);
    read([entry("a"), entry("b")]);
    expect(card()).toBeNull();
  });
});

describe("two tabs", () => {
  it("stays silent under an open dialog on the screen, not for one scrolled out of it", () => {
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    const at = (top: number) => { dialog.getBoundingClientRect = () => new DOMRect(0, top, 300, 200); };
    at(100);
    read([entry("a")]);
    read([entry("a"), entry("b")]);
    expect(card()).toBeNull();
    at(-5000);
    read([entry("a"), entry("b"), entry("c")]);
    expect(card()?.textContent).toBe("Komentar c");
  });

  it("does not show what the other tab has shown, and tells it of its own by id only", () => {
    read([entry("a")]);
    otherTab(0, ["b"]);
    read([entry("a"), entry("b")]);
    expect(card()).toBeNull();
    read([entry("a"), entry("b"), entry("c")]);
    expect(card()).not.toBeNull();
    expect(Channel.sent).toEqual([{ from: expect.any(Number), ids: ["c"] }]);
  });

  it("does not tell the other tab of a line this one had no place to show", () => {
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    dialog.getBoundingClientRect = () => new DOMRect(0, 100, 300, 200);
    read([entry("a")]);
    read([entry("a"), entry("b")]);
    expect(Channel.sent).toEqual([]);
    dialog.remove();
    history.replaceState(null, "", "/student/radni-prostor/c");
    read([entry("a"), entry("b"), entry("c")]);
    expect(Channel.sent).toEqual([]);
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    read([entry("a"), entry("b"), entry("c"), entry("d")]);
    expect(Channel.sent).toEqual([]);
    hidden.mockRestore();
    wait(5000);
    wait(150);
    act(() => document.querySelector<HTMLElement>("[aria-haspopup=dialog]")!.click());
    read([entry("a"), entry("b"), entry("c"), entry("d"), entry("e")]);
    expect(card()).toBeNull();
    expect(Channel.sent).toEqual([]);
  });

  it("keeps one card when both show it at the same moment", () => {
    read([entry("a")]);
    read([entry("a"), entry("b")]);
    otherTab(2, ["b"]);
    expect(card()).not.toBeNull();
    otherTab(-1, ["b"]);
    expect(card()).toBeNull();
  });
});

describe("the card", () => {
  const show = (extra: Partial<NotificationEntry> = {}) => {
    read([entry("a")]);
    read([entry("a"), entry("b", extra)]);
  };

  it("leaves after five seconds, and the count waits while the pointer or the focus is on it", () => {
    show();
    wait(4000);
    act(() => { card()!.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })); });
    wait(20_000);
    expect(card()).not.toBeNull();
    act(() => { card()!.dispatchEvent(new MouseEvent("pointerout", { bubbles: true })); });
    wait(900);
    act(() => card()!.querySelector("a")!.focus());
    wait(20_000);
    expect(card()?.dataset.leaving).toBeUndefined();
    act(() => card()!.querySelector("a")!.blur());
    wait(100);
    expect(card()?.dataset.leaving).toBe("");
    wait(150);
    expect(card()).toBeNull();
  });

  it("does not take the focus, and Escape gives it back to the bell", () => {
    show();
    expect(document.activeElement).toBe(document.body);
    act(() => card()!.querySelector("a")!.focus());
    act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
    wait(150);
    expect(card()).toBeNull();
    expect(document.activeElement?.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("goes away on a pull down without opening, and returns after a short one", () => {
    show();
    const link = card()!.querySelector("a")!;
    link.addEventListener("click", (event) => event.preventDefault());
    pointer("pointerdown", 100);
    pointer("pointermove", 120);
    pointer("pointerup", 120);
    act(() => link.click());
    expect(card()?.dataset.leaving).toBeUndefined();
    pointer("pointerdown", 100);
    pointer("pointermove", 150);
    pointer("pointerup", 150);
    act(() => link.click());
    wait(150);
    expect(card()).toBeNull();
    expect(opened).not.toHaveBeenCalled();
  });

  it("opens on the first Enter after a short pull that ended with no click", () => {
    show();
    const link = card()!.querySelector("a")!;
    link.addEventListener("click", (event) => event.preventDefault());
    pointer("pointerdown", 100);
    pointer("pointermove", 120);
    pointer("pointerup", 120);
    act(() => { link.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
    act(() => link.click());
    expect(opened).toHaveBeenCalledTimes(1);
  });

  it("opens the line and names its work in the second row", () => {
    show({ about: "Seminarski rad" });
    expect(card()?.textContent).toBe("Komentar bSeminarski rad");
    const link = card()!.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/student/radni-prostor/b");
    link.addEventListener("click", (event) => event.preventDefault());
    act(() => link.click());
    expect(opened).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    expect(card()).toBeNull();
  });
});
