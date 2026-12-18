// @vitest-environment jsdom
// The Mentor tab wrapper: counts and filters by the state the cards report, heading with the "⋯" and the foot's ask button.
// Menu and quote behaviour of a card lives in thread/ThreadCard.dom.test.ts.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { setMentorView } from "../../../../../../src/components/editor/experience/mentor-view.ts";
import { COMMENT_MORE_EVENT, takeCommentMore } from "../comments/comment-more";
import { MentorTab } from "./MentorTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); setMentorView(false); });

const card = (id: string, resolved = false) => h("li", { key: id, "data-cid": id, "data-resolved": resolved ? "" : undefined }, h("p", null, "Komentar"));
const render = () => {
  root = createRoot(host);
  act(() => root!.render(h(MentorTab, { onOpenPlan: () => undefined, children: h("section", { "data-comments-root": "" }, h("ul", { className: "list" }, card("a"), card("b"), card("c", true))) })));
};
const q = (sel: string) => host.querySelector<HTMLElement>(sel)!;

describe("MentorTab", () => {
  it("counts open and solved cards and filters by the state the cards report", () => {
    render();
    const filters = [...host.querySelectorAll(".mentor-tab__filter")].map((b) => b.textContent ?? "");
    expect(filters[0]).toContain("2");
    expect(filters[1]).toContain("1");
    expect(q("[data-mentor-tab]").getAttribute("data-show")).toBe("open");
    act(() => { (host.querySelectorAll(".mentor-tab__filter")[1] as HTMLElement).click(); });
    expect(q("[data-mentor-tab]").getAttribute("data-show")).toBe("solved");
  });

  // Daniel 18. 12.: the "⋯" is at the end of the heading and asks the Comments card for its window, instead of unfolding parts in the panel.
  it("puts the \"⋯\" at the end of the heading, where it asks for the card's window", () => {
    render();
    const dots = q(".mentor-tab__head").lastElementChild as HTMLButtonElement;
    expect(dots.classList.contains("mentor-tab__dots")).toBe(true);
    expect(dots.getAttribute("aria-haspopup")).toBe("dialog");
    expect(q(".mentor-tab__filters").querySelector(".mentor-tab__dots")).toBeNull();
    let asked = 0;
    const count = () => { asked += 1; };
    document.addEventListener(COMMENT_MORE_EVENT, count);
    act(() => { dots.click(); });
    document.removeEventListener(COMMENT_MORE_EVENT, count);
    expect(asked).toBe(1);
    expect(takeCommentMore()).toBe(true);
    expect(q("[data-mentor-tab]").hasAttribute("data-more")).toBe(false);
  });

  it("gives the foot's ask button a leading plus icon", () => {
    render();
    const ask = q(".mentor-tab__ask");
    expect(ask.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(ask.textContent).toBe("Pitaj mentora");
  });

  // ED-MENTOR-POGLED (replaces the removed "Kako vidi nastavnik" panel test): the mentor's view on the same page shows the
  // open topics and, for the student, writes nothing: "Pitaj mentora" is off. Back to writing turns it on again.
  it("in the mentor's view turns to the open topics and offers no way to write", () => {
    render();
    act(() => { (host.querySelectorAll(".mentor-tab__filter")[1] as HTMLElement).click(); });
    expect(q("[data-mentor-tab]").getAttribute("data-show")).toBe("solved");
    act(() => setMentorView(true));
    expect(q("[data-mentor-tab]").getAttribute("data-show")).toBe("open");
    const writers = () => [...host.querySelectorAll<HTMLButtonElement>(".mentor-tab__ask, .mentor-tab__write")];
    expect(writers().length).toBeGreaterThan(0);
    expect(writers().every((b) => b.disabled)).toBe(true);
    act(() => setMentorView(false));
    expect(writers().every((b) => !b.disabled)).toBe(true);
  });
});
