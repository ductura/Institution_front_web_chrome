// @vitest-environment jsdom
// The Mentor tab wrapper: counts and filters by the state the cards report, heading, chrome toggle and the foot's ask button.
// Menu and quote behaviour of a card lives in thread/ThreadCard.dom.test.ts.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { setMentorView } from "../../../../../../src/components/editor/experience/mentor-view.ts";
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

  it("keeps the heading to the title and the people icon, with the chrome toggle at the end of the filter row", () => {
    render();
    expect(q(".mentor-tab__head").querySelector("button")).toBeNull();
    const row = q(".mentor-tab__filters");
    expect(row.lastElementChild!.classList.contains("mentor-tab__dots")).toBe(true);
    expect(q("[data-mentor-tab]").hasAttribute("data-more")).toBe(false);
    act(() => { (row.lastElementChild as HTMLElement).click(); });
    expect(q("[data-mentor-tab]").hasAttribute("data-more")).toBe(true);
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
