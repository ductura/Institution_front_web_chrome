// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { mentorView, setMentorView, useSubmittedMentorPreview } from "./experience/mentor-view";
import { OPEN_PANEL_EVENT, requestedPanel } from "./layout-prefs/open-panel";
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

function Submitted({ revision }: { revision: number | undefined }) {
  useSubmittedMentorPreview("00000000-0000-4000-8000-000000000033", revision);
  return bar({ readOnly: true });
}

it("opens draft comments without switching role, including when a stale preview command fires", () => {
  act(() => root.render(bar()));
  expect(toggle().hasAttribute("aria-pressed")).toBe(false);
  expect(toggle().disabled).toBe(false);
  const groups: (string | null)[] = [];
  document.addEventListener(OPEN_PANEL_EVENT, event => groups.push(requestedPanel(event)), { once: true });
  act(() => toggle().click());
  expect(groups).toEqual(["comments"]);
  expect(mentorView()).toBe(false);
  act(() => setMentorView(true));
  expect(mentorView()).toBe(false);
  expect(host.querySelector("a[href*='kako-vidi-nastavnik']")).toBeNull();
});

it("limits the preview to the submitted revision and clears it when the revision changes", () => {
  act(() => root.render(h(Submitted, { revision: undefined })));
  act(() => setMentorView(true));
  expect(mentorView()).toBe(false);
  act(() => root.render(h(Submitted, { revision: 1 })));
  expect(toggle().getAttribute("aria-pressed")).toBe("false");
  act(() => toggle().click());
  expect(toggle().getAttribute("aria-pressed")).toBe("true");
  expect(mentorView()).toBe(true);
  act(() => toggle().click());
  expect(mentorView()).toBe(false);
  act(() => toggle().click());
  expect(mentorView()).toBe(true);
  act(() => root.render(h(Submitted, { revision: 2 })));
  expect(mentorView()).toBe(false);
  act(() => toggle().click());
  expect(mentorView()).toBe(true);
  act(() => root.render(bar()));
  expect(mentorView()).toBe(false);
  expect(toggle().hasAttribute("aria-pressed")).toBe(false);
});
