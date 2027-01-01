// @vitest-environment jsdom
// The track of the replay over the changes that are replayed: where each session, kind and mark stands. Synthetic numbers only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { LookKind } from "./kinds";
import type { SessionSpan } from "./model";
import { SessionBar, type SessionBarProps } from "./SessionBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const span = (number: number, first: number, last: number): SessionSpan => ({ number, first, last, startedAt: `2026-10-${10 + (number % 18)}T09:00:00.000Z`, endedAt: `2026-10-${10 + (number % 18)}T09:30:00.000Z` });
const steps = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

type Options = Partial<SessionBarProps> & Pick<SessionBarProps, "steps">;
function render(props: Options) {
  act(() => root!.render(h(SessionBar, { kinds: new Map(), spans: [], n: 1, total: props.steps.length, held: false, session: null, alone: false, filter: new Set<LookKind>(),
    bookmarks: [], sent: new Map(), loop: null, onSeek: () => undefined, ...props })));
}

function mount(props: Options): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  render(props);
  return host.querySelector<HTMLElement>("[data-rp-track]")!;
}
const style = (el: Element | null) => (el as HTMLElement).style;

describe("the track of the replay", () => {
  it("has one mark for each change, and one shape for each kind above 120 changes, with neighbours joined", () => {
    const kinds = new Map<number, LookKind>([[3, "paste"], [5, "delete"]]);
    const few = mount({ steps: steps(5), kinds });
    expect([...few.querySelectorAll<HTMLElement>(".vr")].map((el) => el.dataset.tone)).toEqual(["type", "type", "paste", "type", "delete"]);
    expect(few.querySelector("svg")).toBeNull();
    act(() => root!.unmount()); document.body.innerHTML = "";
    const many = mount({ steps: steps(130), kinds });
    expect(many.querySelectorAll(".vr")).toHaveLength(0);
    expect([...many.querySelectorAll<SVGPathElement>("path")].map((el) => [el.dataset.tone, el.getAttribute("d")])).toEqual([
      ["type", "M0 0h2v1h-2zM3 0h1v1h-1zM5 0h125v1h-125z"], ["delete", "M4 0h1v1h-1z"], ["paste", "M2 0h1v1h-1z"],
    ]);
  });

  it("runs over the changes replayed only: a chapter's changes from two sessions fill the whole track", () => {
    const onSeek = vi.fn();
    const spans = [span(1, 1, 10), span(2, 11, 20)];
    const track = mount({ steps: [2, 5, 14, 19], spans, n: 14, total: 20, session: spans[1]!, bookmarks: [5, 7], onSeek });
    expect([...track.querySelectorAll(".seg")].map((el) => style(el).left)).toEqual(["0%", "50%"]);
    // Of the second session one of two changes is done.
    expect([...track.querySelectorAll(".seg i")].map((el) => style(el).width)).toEqual(["100%", "50%"]);
    // The bookmark on a change outside the chapter is not on its track.
    expect(track.querySelectorAll(".ozn")).toHaveLength(1);
    const slider = track.querySelector("input")!;
    expect([slider.min, slider.max, slider.value]).toEqual(["1", "4", "3"]);
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, "4");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onSeek).toHaveBeenCalledWith(19);
  });

  it("seeks once without moving focus when the native range returns to its former maximum", () => {
    const onSeek = vi.fn();
    const track = mount({ steps: steps(3), n: 3, onSeek });
    const slider = track.querySelector("input")!;
    slider.focus();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    // In Chromium reducing max clamps the value before React updates it, without an input event.
    slider.max = "1";
    set.call(slider, "1");
    render({ steps: [1], n: 1, total: 3, onSeek });
    render({ steps: steps(3), n: 1, onSeek });
    expect(slider.value).toBe("1");
    expect(onSeek).not.toHaveBeenCalled();
    act(() => {
      set.call(slider, "3");
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onSeek).toHaveBeenCalledExactlyOnceWith(3);
    expect(document.activeElement).toBe(slider);
  });

  it("dims the kinds that are filtered out, and marks the part that plays over again", () => {
    const track = mount({ steps: steps(4), kinds: new Map<number, LookKind>([[2, "paste"]]), filter: new Set<LookKind>(["paste"]), loop: { from: 2, to: 3 } });
    expect([...track.querySelectorAll(".vr")].map((el) => el.classList.contains("tiho"))).toEqual([true, false, true, true]);
    expect([style(track.querySelector("[data-rp-loop]")).left, style(track.querySelector("[data-rp-loop]")).width]).toEqual(["25%", "calc(50% - 3px)"]);
  });

  it.each([
    ["2026-12-31T22:30:00.000Z", "2026-12-31T23:30:00.000Z", ["31. 12. 2026.", "1. 1. 2027."]],
    ["2026-12-31T23:30:00.000Z", "2027-01-01T01:30:00.000Z", ["1. 1.", "1. 1."]],
  ] as const)("shows the year only across a Zagreb year boundary, from %s to %s", (first, second, labels) => {
    const spans = [first, second].map((startedAt, i) => ({ ...span(i + 1, i + 1, i + 1), startedAt, endedAt: startedAt }));
    const track = mount({ steps: steps(2), spans });
    expect([...track.querySelectorAll(".ime")].map((el) => el.textContent)).toEqual(labels);
  });

  it("lets a name that does not fit go only when there are many sessions", () => {
    const few = mount({ steps: steps(24), spans: Array.from({ length: 12 }, (_, i) => span(i + 1, i * 2 + 1, i * 2 + 2)) });
    expect(few.querySelector(".gusto")).toBeNull();
    act(() => root!.unmount()); document.body.innerHTML = "";
    const many = mount({ steps: steps(26), spans: Array.from({ length: 13 }, (_, i) => span(i + 1, i * 2 + 1, i * 2 + 2)) });
    expect(many.querySelector(".gusto")).not.toBeNull();
    expect(many.querySelectorAll(".seg")).toHaveLength(13);
  });

  it("leaves out of a crowded track only what the style sheet would hide, and draws it again in a wider window", () => {
    const width = window.innerWidth;
    const resize = (to: number) => act(() => { window.innerWidth = to; window.dispatchEvent(new Event("resize")); });
    // 100 sessions of two changes in a window 1000 px wide: at most 10 px each, under both widths the sheet hides names at.
    const spans = Array.from({ length: 100 }, (_, i) => span(i + 1, i * 2 + 1, i * 2 + 2));
    window.innerWidth = 1000;
    try {
      const track = mount({ steps: steps(200), spans, n: 3 });
      const count = (selector: string) => track.querySelectorAll(selector).length;
      expect([count(".seg"), count(".seg b"), count(".ime"), count(".seg i")]).toEqual([100, 0, 0, 2]);
      expect([...track.querySelectorAll(".seg i")].map((el) => style(el).width)).toEqual(["100%", "50%"]);
      resize(2000); // At most 20 px each: the number may fit, the day cannot.
      expect([count(".seg b"), count(".ime")]).toEqual([100, 0]);
      resize(5000);
      expect([count(".seg b"), count(".ime")]).toEqual([100, 100]);
    } finally { window.innerWidth = width; }
  });
});
