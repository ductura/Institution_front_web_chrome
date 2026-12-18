// @vitest-environment jsdom
// ED-MENTOR-POGLED: the Mentor button is a switch on the same page. The first click turns the mentor's view on,
// the second returns to writing; a tab of the bar also leaves it. A submitted work keeps it off. Test assignment.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { mentorView, setMentorView } from "./experience/mentor-view";
import { TopBarCenterSlot, WorkspaceTopBarView } from "./WorkspaceTopBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  setMentorView(false);
});

const bar = (props: Record<string, unknown> = {}) => h(TopBarCenterSlot.Provider, { value: h("div", null, "alati") },
  h(WorkspaceTopBarView, { assignmentId: "00000000-0000-4000-8000-000000000031", title: "Ogledni rad", online: true, theme: "light", onTheme: () => {}, ...props } as Parameters<typeof WorkspaceTopBarView>[0]));
const toggle = () => host.querySelector<HTMLButtonElement>("button[data-mentor-switch]")!;

it("turns the mentor's view on with the first click and back to writing with the second, on the same page", () => {
  act(() => root.render(bar()));
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
  expect(toggle().disabled).toBe(false);
  act(() => toggle().click());
  expect(toggle().getAttribute("aria-pressed")).toBe("true");
  expect(mentorView()).toBe(true);
  expect(toggle().disabled).toBe(false);
  act(() => toggle().click());
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
  expect(mentorView()).toBe(false);
  expect(host.querySelector("a[href*='kako-vidi-nastavnik']")).toBeNull();
});

it("is off on a submitted work", () => {
  act(() => root.render(bar({ readOnly: true })));
  expect(toggle().disabled).toBe(true);
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
});
