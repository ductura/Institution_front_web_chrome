// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import SubmittedOverview from "./SubmittedOverview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each(["student", "teacher"] as const)("keeps the %s replay slider, session number and link in sync", (role) => {
  const sessions = Array.from({ length: 7 }, (_, i) => ({
    from: new Date(Date.UTC(2026, 10, i + 1, 8)).toISOString(),
    to: new Date(Date.UTC(2026, 10, i + 1, 9)).toISOString(),
  }));
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    act(() => root.render(createElement(SubmittedOverview, {
      revision: 3, submittedAt: "2026-11-08T11:00:00.000Z", sessions, role, replayHref: "/reprodukcija", children: null,
    })));
    const range = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    const select = host.querySelector("select")!;
    const check = (number: number) => {
      expect(range.valueAsNumber).toBe(number);
      expect(range.getAttribute("aria-valuetext")).toContain("Sesija " + number + " od 7");
      expect(select.selectedIndex).toBe(number - 1);
      const query = host.querySelector<HTMLAnchorElement>('a[href*="sesija="]')!.search;
      expect(new URLSearchParams(query).get("sesija")).toBe(sessions[number - 1]!.from);
    };
    check(7);
    act(() => {
      range.valueAsNumber = 1;
      range.dispatchEvent(new Event("input", { bubbles: true }));
    });
    check(1);
    act(() => {
      select.selectedIndex = 3;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    check(4);
  } finally {
    act(() => root.unmount());
  }
});
