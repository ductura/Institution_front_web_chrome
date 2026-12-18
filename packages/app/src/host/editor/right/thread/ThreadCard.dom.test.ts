// @vitest-environment jsdom
// The shared thread card of the Mentor panel: the menu opens from the dots, closes after an action and on Escape; the quote shows the place.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThreadCard } from "./ThreadCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); });

const shown = vi.fn();
const resolve = vi.fn();
const card = (id: string, extra: Record<string, unknown> = {}) => h(ThreadCard, {
  key: id, id, kind: "must", label: "Obavezno", moreLabel: "Više radnji", quote: "„Uvodni tekst”", onShowQuote: () => shown(id),
  foot: h("button", { type: "button", "data-act": "reply" }, "Odgovori"),
  menu: h("button", { type: "button", "data-act": "resolve", onClick: () => resolve(id) }, "Riješi"),
  ...extra,
} as never, h("p", null, "Komentar"));
const render = (...ids: string[]) => {
  root = createRoot(host);
  act(() => root!.render(h("ul", null, ...ids.map((id) => card(id)))));
};
const q = (sel: string) => host.querySelector<HTMLElement>(sel)!;

describe("ThreadCard", () => {
  it("renders the kind, the quote, the foot and the hooks other code reads", () => {
    render("a");
    const li = q('[data-cid="a"]');
    expect(li.getAttribute("data-comment-kind")).toBe("must");
    expect(li.textContent).toContain("Obavezno");
    expect(li.textContent).not.toContain("·");
    expect(li.querySelector('[data-act="reply"]')).not.toBeNull();
  });

  it("renders as an article with its own number, extra head content, root props and content below the foot", () => {
    root = createRoot(host);
    act(() => root!.render(card("t", {
      as: "article", number: 7, headExtra: h("button", { type: "button", "data-pin": "" }, "Pin"),
      rootProps: { tabIndex: 0, "data-thread-number": 7, "aria-label": "Komentar 7" },
      below: h("form", { "data-below": "" }), menu: undefined, quote: "Navod", quoteTitle: "Cijeli navod",
    })));
    const article = q("article[data-cid=t]");
    expect(article.getAttribute("aria-label")).toBe("Komentar 7");
    expect(article.getAttribute("data-thread-number")).toBe("7");
    expect(article.querySelector("header")!.textContent).toContain("7");
    expect(article.querySelector("header [data-pin]")).not.toBeNull();
    expect(article.querySelector("[data-card-dots]")).toBeNull();
    expect(article.querySelector("[data-card-quote]")!.getAttribute("title")).toBe("Cijeli navod");
    expect(article.querySelector(".foot ~ [data-below], [data-below]")).not.toBeNull();
  });

  it("opens the menu from the dots and closes the other card's menu", () => {
    render("a", "b");
    const first = q('[data-cid="a"]');
    expect(first.hasAttribute("data-menu")).toBe(false);
    act(() => { first.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    expect(first.hasAttribute("data-menu")).toBe(true);
    expect(first.querySelector("[data-card-dots]")!.getAttribute("aria-expanded")).toBe("true");
    const dots = q('[data-cid="b"] [data-card-dots]');
    act(() => { dots.dispatchEvent(new Event("pointerdown", { bubbles: true })); dots.click(); });
    expect(first.hasAttribute("data-menu")).toBe(false);
    expect(q('[data-cid="b"]').hasAttribute("data-menu")).toBe(true);
  });

  it("closes the menu after an action and on Escape", () => {
    render("a");
    const li = q('[data-cid="a"]');
    act(() => { li.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    act(() => { li.querySelector<HTMLElement>('[data-act="resolve"]')!.click(); });
    expect(resolve).toHaveBeenCalledWith("a");
    expect(li.hasAttribute("data-menu")).toBe(false);
    act(() => { li.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(li.hasAttribute("data-menu")).toBe(false);
  });

  it("shows the place in the text when the quote is clicked", () => {
    shown.mockClear();
    render("b");
    act(() => { q('[data-cid="b"] button[class*="quote"]').click(); });
    expect(shown).toHaveBeenCalledWith("b");
  });

  it("marks a resolved card and keeps the state words for assistive technology", () => {
    root = createRoot(host);
    act(() => root!.render(h("ul", null, card("r", { resolved: true, state: "riješeno" }))));
    expect(q('[data-cid="r"]').hasAttribute("data-resolved")).toBe(true);
    expect(host.textContent).toContain("riješeno");
  });
});
