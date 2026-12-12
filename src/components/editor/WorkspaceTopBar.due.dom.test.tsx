// @vitest-environment jsdom
// ED-TRAKA-GORE: an editor left open keeps its deadline true: the line turns to "soon" when the last 24 hours begin
// and to "passed" when the deadline passes, without a reload. Invented assignment.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { TopBarCenterSlot, WorkspaceTopBarView } from "./WorkspaceTopBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 3_600_000;
const START = Date.parse("2026-12-10T10:00:00.000Z");
let root: Root;
let host: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

// The deadline line is the one bar's (the tools merged into its centre).
const bar = (props: Record<string, unknown>) => h(TopBarCenterSlot.Provider, { value: h("div", null, "alati") },
  h(WorkspaceTopBarView, { assignmentId: "00000000-0000-4000-8000-000000000024", title: "Izmišljeni rad", online: true, theme: "light", onTheme: () => {}, ...props } as Parameters<typeof WorkspaceTopBarView>[0]));
const due = () => host.querySelector("[data-due]")?.getAttribute("data-due");

it("turns to soon at 24 hours before the deadline and to passed at it, while open", () => {
  const dueAt = new Date(START + 25 * HOUR).toISOString();
  act(() => root.render(bar({ dueAt })));
  expect(due()).toBe("later");
  act(() => { vi.advanceTimersByTime(HOUR - 1000); });
  expect(due()).toBe("later");
  act(() => { vi.advanceTimersByTime(2000); });
  expect(due()).toBe("soon");
  act(() => { vi.advanceTimersByTime(24 * HOUR); });
  expect(due()).toBe("passed");
});

it("keeps a fixed now as it is", () => {
  const dueAt = new Date(START + 2 * HOUR).toISOString();
  act(() => root.render(bar({ dueAt, now: START - 30 * HOUR })));
  act(() => { vi.advanceTimersByTime(3 * HOUR); });
  expect(due()).toBe("later");
});
