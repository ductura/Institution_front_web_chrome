// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CommentThread } from "@/client/comments";
import type { PlacedThread } from "@/components/teacher/TeacherComments";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { PlanContext } from "../n06/PlanContext";
import { teacherCommentsMessages as t } from "./messages.hr";
import TeacherCommentsPanel from "./TeacherCommentsPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
let text: HTMLElement | null = null;
let wide = true;

const rect = (top: number, bottom: number) => () => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
/** A text of three invented paragraphs: two on screen (window 768 px high), one far below. */
const drawText = () => {
  text = document.body.appendChild(document.createElement("div"));
  text.getBoundingClientRect = rect(0, 3000);
  for (const [id, top] of [["n1", 100], ["n2", 400], ["n3", 2000]] as const) {
    const p = text.appendChild(document.createElement("p"));
    p.setAttribute("data-node-id", id);
    p.textContent = `Ogledni odlomak ${id}.`;
    p.getBoundingClientRect = rect(top, top + 80);
  }
};
const thread = (id: string, number: number, quote: string): CommentThread => ({
  id, number, state: "open", revision: null, comments: [],
  anchor: { nodeId: "n1" as never, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
});
const placedOn = (id: string, nodeId: string, quote: string): PlacedThread => ({
  thread: thread(id, Number(id.slice(1)), quote), range: { nodeId: nodeId as never, start: 0, end: 3 }, pending: false,
});
const PLACED = [placedOn("t1", "n3", "navod dolje"), placedOn("t2", "n2", "navod u sredini"), placedOn("t3", "n1", "navod gore")];

const render = async ({
  withText = true, placed = PLACED, readOnly = true, onShow = () => undefined,
}: {
  withText?: boolean;
  placed?: PlacedThread[];
  readOnly?: boolean;
  onShow?: (range: NonNullable<PlacedThread["range"]>) => void;
} = {}) => {
  host ??= document.body.appendChild(document.createElement("div"));
  root ??= createRoot(host);
  await act(async () => {
    root!.render(createElement(TeacherCommentsPanel, {
      documentId: "d1", outcome: { kind: "ok", threads: placed.map((p) => p.thread) }, placed, nodeOrder: [], draft: null, revision: 1,
      current: () => true, readOnly, textRoot: withText ? () => text : undefined,
      onReload: () => undefined, onDraftDone: () => undefined, onShow,
    }));
  });
};
// The „Uz tekst” choice of the sliding switch, and „Svi”, which turns it off again (Daniel 4. 12.).
const pick = (text: string) =>
  ([...host!.querySelectorAll("[role=group] button")].find((b) => b.textContent === text) as HTMLButtonElement | undefined) ?? null;
const toggle = () => pick(t.along.button);
const titles = () => [...host!.querySelectorAll("article [data-card-quote]")].map((b) => b.textContent);

beforeEach(() => {
  wide = true;
  window.matchMedia = ((query: string) => ({
    matches: wide, media: query, onchange: null,
    addEventListener: () => undefined, removeEventListener: () => undefined,
    addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  drawText();
});
afterEach(() => { act(() => root?.unmount()); host?.remove(); text?.remove(); root = null; host = null; text = null; });

describe("„Uz tekst” in the mentor's comments (ED-131)", () => {
  it("shows every comment until the switch is on, then only those beside the text on screen", async () => {
    await render();
    await render(); // the text root is read once the page has drawn it
    expect(toggle()?.getAttribute("aria-pressed")).toBe("false");
    expect(host!.textContent).toContain(t.along.off);
    expect(titles()).toHaveLength(3);

    await act(async () => { toggle()!.click(); });
    expect(toggle()?.getAttribute("aria-pressed")).toBe("true");
    expect(host!.textContent).toContain(t.along.on);
    expect(titles()).toHaveLength(2);
    expect(titles().join(" ")).toMatch(/gore.*sredini/);
    expect(host!.textContent).toContain(t.along.rest.replace("{n}", "1"));

    await act(async () => { pick(t.along.all)!.click(); });
    expect(toggle()?.getAttribute("aria-pressed")).toBe("false");
    expect(titles()).toHaveLength(3);
  });

  it("says so when no commented text is on screen", async () => {
    await render();
    await render();
    for (const p of text!.querySelectorAll("p")) p.getBoundingClientRect = rect(5000, 5100);
    await act(async () => { toggle()!.click(); });
    expect(titles()).toHaveLength(0);
    expect(host!.textContent).toContain(t.along.none);
  });

  it("has no switch on a narrow screen or without the text", async () => {
    wide = false;
    await render();
    await render();
    expect(toggle()).toBeNull();
    wide = true;
    await act(async () => root!.unmount());
    root = null;
    await render({ withText: false });
    expect(toggle()).toBeNull();
    expect(titles()).toHaveLength(3);
  });
});

it("marks only a lost anchor and retains the comment actions and the jump to a placed range", async () => {
  const c = messagesHr.comments;
  const general = { thread: { ...thread("t1", 1, ""), anchor: null }, range: null, pending: false };
  const loading = { thread: thread("t2", 2, "navod još nije prikazan"), range: null, pending: true };
  const lost = { thread: thread("t3", 3, "izgubljeni navod"), range: null, pending: false };
  const moved = placedOn("t4", "n2", "premješteni navod");
  const onShow = vi.fn();

  await render({ placed: [general, loading, lost, moved], readOnly: false, onShow });

  const cards = [...host!.querySelectorAll("article")];
  const button = (card: HTMLElement, label: string) =>
    [...card.querySelectorAll("button")].find((item) => item.textContent === label);
  expect(cards).toHaveLength(4);
  expect(cards.map((card) => card.textContent?.includes(c.notPlaced))).toEqual([false, false, true, false]);
  for (const card of cards) {
    expect(button(card, t.resolve)).toBeDefined();
    expect(card.querySelector("textarea")).not.toBeNull();
  }
  for (const card of cards.slice(0, 3)) {
    expect(card.querySelector("button[data-card-quote]")).toBeNull();
  }

  await act(async () => { cards[3]!.querySelector<HTMLButtonElement>("button[data-card-quote]")!.click(); });
  expect(onShow).toHaveBeenCalledExactlyOnceWith(moved.range);
});

it("filters answered threads as open, keeps replies while filtering and reveals a pin outside the filter", async () => {
  const placed = PLACED.map((p, index): PlacedThread => ({
    ...p, thread: { ...p.thread, state: index === 0 ? "resolved" : index === 1 ? "answered" : "open" },
  }));
  const onShow = vi.fn();
  await render({ placed, readOnly: false, onShow });
  expect(titles()).toHaveLength(2);
  const panel = host!.querySelector<HTMLElement>("[data-studio-comments]")!;
  const active = () => panel.querySelector<HTMLElement>("[data-active=true]");
  expect(active()?.dataset.threadNumber).toBe("2");
  await act(async () => panel.querySelector<HTMLButtonElement>(`button[aria-label="${t.next}"]`)!.click());
  expect(active()?.dataset.threadNumber).toBe("3");
  expect(onShow).toHaveBeenLastCalledWith(placed[2]!.range);
  await act(async () => active()!.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click());
  const input = active()!.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Moja skica");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { panel.dispatchEvent(new CustomEvent("studio-thread", { detail: 1 })); });
  expect(titles()).toHaveLength(1);
  expect(active()?.dataset.threadNumber).toBe("1");
  expect(document.activeElement).toBe(active());
  expect(active()?.querySelector("textarea")).toBeNull();
  const filters = panel.querySelectorAll<HTMLButtonElement>(`[aria-label="${t.filterLabel}"] button`);
  await act(async () => filters[2]!.click());
  expect(titles()).toHaveLength(3);
  expect(panel.querySelector<HTMLTextAreaElement>('[data-thread-number="3"] textarea')?.value).toBe("Moja skica");
  await act(async () => filters[0]!.click());
  await act(async () => panel.querySelector<HTMLButtonElement>(`button[aria-label="${t.previous}"]`)!.click());
  expect(active()?.dataset.threadNumber).toBe("3");
});

it("shows verified chapter, category, linked quotes and only bookmarks open comments", async () => {
  const toggle = vi.fn();
  const onShow = vi.fn();
  const next = PLACED[1]!;
  const first = PLACED[0]!;
  const placed: PlacedThread[] = [
    { ...first, thread: { ...first.thread, kind: "sugg", also: [next.thread.anchor!],
      comments: [{ id: "c1", role: "teacher", isOwn: true, body: "Dopuni metodologiju.",
        createdWindow: "2026-12-10T12:00:00.000Z", deletedWindow: null }] } },
    { ...next, thread: { ...next.thread, state: "resolved" } },
  ];
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(PlanContext.Provider, { value: { included: () => true, toggle } },
      createElement(TeacherCommentsPanel, {
        documentId: "d1", outcome: { kind: "ok", threads: placed.map((p) => p.thread) }, placed,
        nodeOrder: [{ id: "n2" }, { id: "h" as never, type: "heading", level: 1,
          children: [{ type: "text", text: "Metoda", marks: [] }] }, { id: "n3" }],
        draft: null, revision: 1, current: () => true, readOnly: false,
        locate: (anchor) => anchor === next.thread.anchor ? next.range : null,
        onReload: () => undefined, onDraftDone: () => undefined, onShow,
      })));
  });
  const card = host.querySelector<HTMLElement>("article")!;
  expect(card.dataset.kind).toBe("sugg");
  expect(card.querySelector("header")?.textContent).toContain("Metoda");
  await act(async () => card.querySelector<HTMLButtonElement>(`[aria-label="${t.removeFromPlan}"]`)!.click());
  expect(toggle).toHaveBeenCalledExactlyOnceWith(1);
  const links = [...card.querySelectorAll("button")].find((item) => item.textContent?.includes("2 povezana mjesta"))!;
  await act(async () => links.click());
  expect(card.querySelector("ol")?.textContent).toContain(messagesHr.comments.notPlaced);
  await act(async () => card.querySelector<HTMLButtonElement>("ol button")!.click());
  expect(onShow).toHaveBeenCalledExactlyOnceWith(next.range);
  await act(async () => host!.querySelectorAll<HTMLButtonElement>(`[aria-label="${t.filterLabel}"] button`)[1]!.click());
  expect(host.querySelector("article header")?.textContent).not.toContain("Metoda");
  expect(host.querySelector("article [aria-pressed]")).toBeNull();
});

it("reveals collapsed answers and the quoted passage from the thread body, and retains an unfinished reply", async () => {
  const onShow = vi.fn();
  const entry = { id: "c1", body: "Zašto?", role: "teacher", isOwn: true, createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null } as const;
  const second = PLACED[1]!;
  await render({ readOnly: false, onShow, placed: [PLACED[0]!, { ...second, thread: {
    ...second.thread, comments: [entry, { ...entry, id: "c2", role: "student", body: "Zato.", isOwn: false }],
  } }] });
  const card = host!.querySelectorAll("article")[1]!;
  const click = (name: string) => act(async () => [...card.querySelectorAll("button")].find((item) => item.textContent === name)!.click());
  expect(card.textContent).toContain("1 odgovor");
  expect(card.textContent).not.toContain("Zato.");
  await act(async () => card.querySelector("p")!.click());
  expect(onShow).toHaveBeenCalledExactlyOnceWith(second.range);
  expect(card.textContent).toContain("Zato.");
  await click(t.reply);
  const input = card.querySelector("textarea")!;
  expect(document.activeElement).toBe(input);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Moja skica");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(t.cancel);
  expect(input.form?.hidden).toBe(true);
  await click(t.reply);
  expect(input.value).toBe("Moja skica");
  expect(onShow).toHaveBeenCalledTimes(1);
});

it("keeps the original and last two replies in view and preserves a draft when toggling earlier replies", async () => {
  const onShow = vi.fn();
  const first = PLACED[2]!;
  const entry = { id: "c1", body: "Izvor?", role: "teacher", isOwn: true, createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null } as const;
  const comments = [
    entry, { ...entry, id: "c2", role: "student" as const, body: "Prvi izvor.", isOwn: false },
    { ...entry, id: "c3", body: "Dodaj godinu." },
    { ...entry, id: "c4", role: "student" as const, body: "Godina je dodana.", isOwn: false },
    { ...entry, id: "c5", body: "Hvala." },
  ];
  await render({ readOnly: false, onShow, placed: [{ ...first, thread: { ...first.thread, comments } }] });
  const card = host!.querySelector("article")!;
  const toggle = [...card.querySelectorAll("button")].find(button => button.textContent?.startsWith(t.showEarlier))!;
  expect(toggle.textContent).toBe(t.showEarlier + " (2)");
  expect(card.textContent).toContain("Izvor?");
  expect(card.textContent).not.toContain("Prvi izvor.");
  expect(card.textContent).toContain("Godina je dodana.");
  expect(card.textContent).toContain("Hvala.");
  const reply = () => [...card.querySelectorAll("button")].find(button => button.textContent === t.reply)!;
  await act(async () => reply().click());
  const input = card.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, "Još jedan izvor");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(card.textContent).toContain("Prvi izvor.");
  expect(card.textContent).toContain("Dodaj godinu.");
  expect(card.querySelectorAll('[data-role="student"]')).toHaveLength(2);
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(card.textContent).not.toContain("Prvi izvor.");
  expect(input.value).toBe("Još jedan izvor");
  expect(onShow).not.toHaveBeenCalled();
});
