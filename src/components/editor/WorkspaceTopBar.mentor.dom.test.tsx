// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";

import { OPEN_PANEL_EVENT, requestedPanel } from "./layout-prefs/open-panel";
import { ContentsMenuSlot } from "./layout-prefs/contents-menu";
import { TopBarCenterSlot, WorkspaceRoleButton, WorkspaceTopBarView } from "./WorkspaceTopBar";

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
});

const bar = (props: Record<string, unknown> = {}) => h(TopBarCenterSlot.Provider, { value: h("div", null, "alati") },
  h(WorkspaceTopBarView, { assignmentId: "00000000-0000-4000-8000-000000000031", title: "Ogledni rad", online: true, theme: "light", onTheme: () => {}, ...props } as Parameters<typeof WorkspaceTopBarView>[0]));
const toggle = () => host.querySelector<HTMLButtonElement>("button[data-mentor-switch]")!;

it("keeps the same role button and icon but gives only the teacher's student preview a pressed state", () => {
  act(() => root.render(bar()));
  const mentor = toggle();
  expect(mentor.title).toBe("Komentari mentora");
  expect(mentor.hasAttribute("aria-pressed")).toBe(false);
  let clicked = false;
  act(() => root.render(h(WorkspaceRoleButton, { target: "student", label: "Student", title: "Vrati nastavničke alate",
    pressed: true, onClick: () => { clicked = true; } })));
  const student = host.querySelector<HTMLButtonElement>("button[data-student-switch]")!;
  expect(student.className).toBe(mentor.className);
  expect(student.querySelector("svg")!.outerHTML).toBe(mentor.querySelector("svg")!.outerHTML);
  expect(student.getAttribute("aria-label")).toBe("Student");
  expect(student.getAttribute("aria-pressed")).toBe("true");
  expect(student.hasAttribute("data-mentor-switch")).toBe(false);
  act(() => student.click());
  expect(clicked).toBe(true);
});

it("opens draft comments without switching role", () => {
  act(() => root.render(bar()));
  expect(toggle().hasAttribute("aria-pressed")).toBe(false);
  expect(toggle().disabled).toBe(false);
  const groups: (string | null)[] = [];
  document.addEventListener(OPEN_PANEL_EVENT, event => groups.push(requestedPanel(event)), { once: true });
  act(() => toggle().click());
  expect(groups).toEqual(["comments"]);
  expect(toggle().hasAttribute("aria-pressed")).toBe(false);
  expect(host.querySelector("a[href*='kako-vidi-nastavnik']")).toBeNull();
});

it("is off on a submitted work: it offers no preview and asks for no panel", () => {
  act(() => root.render(bar({ readOnly: true })));
  expect(toggle().disabled).toBe(true);
  expect(toggle().title).toBe("Prikaz mentora");
  expect(toggle().hasAttribute("aria-pressed")).toBe(false);
  let asked = 0;
  const count = () => { asked += 1; };
  document.addEventListener(OPEN_PANEL_EVENT, count);
  act(() => toggle().click());
  document.removeEventListener(OPEN_PANEL_EVENT, count);
  expect(asked).toBe(0);
});

it("names the eye as the sample does while its word stays Mentor", () => {
  act(() => root.render(bar()));
  expect(toggle().getAttribute("aria-label")).toBe("Mentor");
  expect(toggle().textContent).toBe("Mentor");
});

it("draws the contents menu before the logo only where the layout offers it, and keeps it mounted while open", () => {
  const menu = () => host.querySelector<HTMLButtonElement>('button[aria-label="Sadržaj i alati"]');
  act(() => root.render(bar()));
  expect(menu()).toBeNull();
  let toggled = 0;
  const withMenu = (open: boolean) => h(ContentsMenuSlot.Provider, { value: { open, toggle: () => { toggled += 1; } } }, bar());
  act(() => root.render(withMenu(false)));
  expect(menu()?.getAttribute("aria-expanded")).toBe("false");
  expect(menu()!.nextElementSibling?.matches('a[href*="moji-zadaci"]')).toBe(true);
  act(() => menu()!.click());
  expect(toggled).toBe(1);
  act(() => root.render(withMenu(true)));
  expect(menu()?.getAttribute("aria-expanded")).toBe("true");
});