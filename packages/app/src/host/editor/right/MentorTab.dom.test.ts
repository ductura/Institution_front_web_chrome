// @vitest-environment jsdom
// The Mentor tab wrapper: counts and filters by the state the cards report, heading with the "⋯" and the foot's ask button.
// Menu and quote behaviour of a card lives in thread/ThreadCard.dom.test.ts.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { setMentorView, useSubmittedMentorPreview } from "../../../../../../src/components/editor/experience/mentor-view.ts";
import { COMMENT_MORE_EVENT, takeCommentMore } from "../comments/comment-more";
import { takeConsult } from "./consult-request";
import { MentorTab } from "./MentorTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); setMentorView(false); });

const card = (id: string, resolved = false) => h("li", { key: id, "data-cid": id, "data-resolved": resolved ? "" : undefined }, h("p", null, "Komentar"));
function SubmittedPreview() {
  useSubmittedMentorPreview("00000000-0000-4000-8000-000000000033", 1);
  return null;
}
const render = (submitted = false) => {
  root = createRoot(host);
  act(() => root!.render(h(MentorTab, { onOpenPlan: () => undefined, children: h("section", { "data-comments-root": "" }, submitted ? h(SubmittedPreview) : null, h("ul", { className: "list" }, card("a"), card("b"), card("c", true))) })));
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

  // Sample: the heading icon is "Konzultacije" and the person row's icon "Zapisnici konzultacija". Both switch to the Work tab
  // (onOpenPlan) and ask for the window there (consult-request.ts); the pen that wrote a comment is the foot's "Pitaj mentora".
  it("asks for Konzultacije from the heading icon and for Zapisnici konzultacija from the person row", () => {
    let switched = 0;
    root = createRoot(host);
    act(() => root!.render(h(MentorTab, { onOpenPlan: () => { switched += 1; }, children: h("ul") })));
    const heading = q(".mentor-tab__head .mentor-tab__consult");
    expect(heading.getAttribute("aria-label")).toBe("Konzultacije");
    act(() => { heading.click(); });
    expect(switched).toBe(1);
    expect(takeConsult()).toBe("slots");
    const minutes = q(".mentor-tab__person .mentor-tab__minutes");
    expect(minutes.getAttribute("aria-label")).toBe("Zapisnici konzultacija");
    act(() => { minutes.click(); });
    expect(switched).toBe(2);
    expect(takeConsult()).toBe("records");
  });

  it("opens the plan row as the Plan dorade window that leads to the shared plan", () => {
    HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
    let opened = 0;
    root = createRoot(host);
    act(() => root!.render(h(MentorTab, { onOpenPlan: () => { opened += 1; }, children: h("ul", null, card("a"), card("c", true)) })));
    expect(q(".mentor-tab__plan").getAttribute("aria-label") ?? q(".mentor-tab__plan").textContent).toContain("Plan dorade");
    act(() => { q(".mentor-tab__plan").click(); });
    expect(opened).toBe(0);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain("Dogovor s mentorom");
    expect(dialog.textContent).toContain("1 od 2 riješeno");
    const go = [...dialog.querySelectorAll("button")].find((b) => b.textContent?.includes("Otvori zajednički plan"))!;
    act(() => { go.click(); });
    expect(opened).toBe(1);
  });

  it("says the sample's text when a filter shows no comments", async () => {
    render();
    expect(host.querySelector("[role=status]")).toBeNull();
    // Every card solved: the open filter is empty while the cards exist.
    await act(async () => { host.querySelectorAll("[data-cid]").forEach((el) => el.setAttribute("data-resolved", "")); });
    expect(q("[role=status]").textContent).toBe("Nema komentara u ovom prikazu.");
  });

  it("gives the foot's ask button a leading plus icon", () => {
    render();
    const ask = q(".mentor-tab__ask");
    expect(ask.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(ask.textContent).toBe("Pitaj mentora");
  });

  // ED-MENTOR-POGLED (replaces the removed "Kako vidi nastavnik" panel test): the mentor's view on the same page shows the
  // open topics and, for the student, writes nothing: "Pitaj mentora" is off. Leaving preview restores the tab controls.
  it("in the mentor's view turns to the open topics and offers no way to write", () => {
    render(true);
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
