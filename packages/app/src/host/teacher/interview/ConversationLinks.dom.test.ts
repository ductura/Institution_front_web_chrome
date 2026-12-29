// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ConversationLinks } from "./ConversationLinks";
import { conversationLinks as text } from "./conversation-links.messages.hr";
import { conversationReview } from "./conversation-review";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("announces the same stop in both open views and never uses an earlier read with a fresh review", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const approved = { version: 3, kind: "approved", card: "Privatno", notice: "Privatno" };
  const views = ["student", "teacher"].map(role => {
    const review = conversationReview(3, approved);
    const links = vi.fn(() => [{ step: 7, source: "editor" as const, characters: 5, href: "/" + role }]);
    return { review, read: { links, boundTo: (signal: AbortSignal) => signal === review.signal } };
  });
  const update = (decision: unknown) => act(() => { views.forEach(view => view.review.update(decision)); });
  try {
    act(() => root.render(views.map((preview, key) => h(ConversationLinks, { preview, key }))));
    expect(Array.from(host.querySelectorAll("a"), a => a.getAttribute("href"))).toEqual(["/student", "/teacher"]);
    const regions = Array.from(host.querySelectorAll('[role="status"][aria-atomic="true"]'));
    expect(regions).toHaveLength(2);
    update({ version: 3, kind: "paused", notice: "Privatno" });
    expect(host.querySelector("a,section")).toBeNull();
    expect(host.textContent).toBe(text.paused.repeat(2));
    for (const region of regions) {
      expect(host.contains(region)).toBe(true);
      expect(region.textContent).toBe(text.paused);
    }
    update(approved);
    expect(host.textContent).toBe(text.paused.repeat(2));
    update({ version: 3, kind: "withdrawn", notice: "Privatno" });
    expect(host.textContent).toBe(text.withdrawn.repeat(2));
    update(null);
    expect(host.childNodes).toHaveLength(0);
    act(() => root.render(views.map(({ read }, key) => h(ConversationLinks, {
      key, preview: { review: conversationReview(3, approved), read },
    }))));
    expect(host.childNodes).toHaveLength(0);
    for (const { read } of views) expect(read.links).toHaveBeenCalledOnce();
  } finally { act(() => root.unmount()); }
});

it("keeps the announcement region mounted while a permitted read is pending", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const review = conversationReview(3, { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" });
  try {
    act(() => root.render(h(ConversationLinks, { preview: { review, read: null } })));
    const region = host.querySelector('[role="status"]');
    expect(region?.textContent).toBe("");
    act(() => review.update({ version: 3, kind: "paused", notice: "Privatno" }));
    expect(host.querySelector('[role="status"]')).toBe(region);
    expect(region?.textContent).toBe(text.paused);
  } finally { act(() => root.unmount()); }
});
