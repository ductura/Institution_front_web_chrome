// @vitest-environment jsdom
// STUD-4 round 3: the Mentor tab's card menu ("⋯") holds the actions the package has no place for on the card; a click on the quote shows the place.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MentorTab } from "./MentorTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); });

const shown = vi.fn();
const card = (id: string) => <li data-cid={id}>
  <div className="meta"><span data-tone="neutral">Pitanje</span><button type="button" data-card-dots="" aria-expanded="false" aria-label="Više radnji">⋯</button></div>
  <p className="quote">„Uvodni tekst”</p>
  <p className="body">Komentar</p>
  <div className="actions">
    <button type="button" data-act="show" onClick={() => shown(id)}>Pokaži u tekstu</button>
    <button type="button" data-act="reply">Odgovori</button>
    <button type="button" data-act="clarify">Trebam pojašnjenje</button>
    <button type="button" data-act="disagree">Ne slažem se</button>
    <button type="button" data-act="resolve">Označi kao riješeno</button>
  </div>
</li>;
const render = () => {
  root = createRoot(host);
  act(() => root!.render(<MentorTab onOpenPlan={() => undefined}><section data-comments-root=""><ul className="list">{card("a")}{card("b")}</ul></section></MentorTab>));
};
const q = (sel: string) => host.querySelector<HTMLElement>(sel)!;

describe("MentorTab card menu (STUD-4)", () => {
  it("keeps every menu action on the card and opens the menu from the card's dots", () => {
    render();
    const first = q('[data-cid="a"]');
    for (const act of ["show", "clarify", "disagree", "resolve"]) expect(first.querySelector(`[data-act="${act}"]`)).not.toBeNull();
    expect(first.hasAttribute("data-menu")).toBe(false);
    act(() => { first.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    expect(first.hasAttribute("data-menu")).toBe(true);
    expect(first.querySelector("[data-card-dots]")!.getAttribute("aria-expanded")).toBe("true");
    // Opening another card's menu closes the first.
    act(() => { q('[data-cid="b"] [data-card-dots]').click(); });
    expect(first.hasAttribute("data-menu")).toBe(false);
    expect(q('[data-cid="b"]').hasAttribute("data-menu")).toBe(true);
  });

  it("closes the menu after an action and on Escape", () => {
    render();
    const first = q('[data-cid="a"]');
    act(() => { first.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    act(() => { first.querySelector<HTMLElement>('[data-act="show"]')!.click(); });
    expect(shown).toHaveBeenCalledWith("a");
    expect(first.hasAttribute("data-menu")).toBe(false);
    act(() => { first.querySelector<HTMLElement>("[data-card-dots]")!.click(); });
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(first.hasAttribute("data-menu")).toBe(false);
  });

  it("keeps the heading to the title and the people icon, with the chrome toggle at the end of the filter row", () => {
    render();
    expect(q(".mentor-tab__head").querySelector("button")).toBeNull();
    const row = q(".mentor-tab__filters");
    expect(row.lastElementChild!.classList.contains("mentor-tab__dots")).toBe(true);
    expect(q("[data-mentor-tab]").hasAttribute("data-more")).toBe(false);
    act(() => { (row.lastElementChild as HTMLElement).click(); });
    expect(q("[data-mentor-tab]").hasAttribute("data-more")).toBe(true);
  });

  it("gives the foot's \"Pitaj mentora\" button a leading plus icon", () => {
    render();
    const ask = q(".mentor-tab__ask");
    expect(ask.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(ask.textContent).toBe("Pitaj mentora");
  });

  it("shows the place in the text when the quote is clicked", () => {
    shown.mockClear();
    render();
    act(() => { q('[data-cid="b"] .quote').click(); });
    expect(shown).toHaveBeenCalledWith("b");
  });
});
