// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { HIDDEN_TIME } from "@/client/hidden-time";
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

it.each(["student", "teacher"] as const)("restores the %s replay choice and steps through sessions on the same day", (role) => {
  const sessions = [8, 10, 12].map(hour => ({
    from: new Date(Date.UTC(2026, 10, 1, hour)).toISOString(),
    to: new Date(Date.UTC(2026, 10, 1, hour, 15)).toISOString(),
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const original = location.href;
  try {
    history.replaceState(null, "", "?sesija=" + encodeURIComponent(sessions[1]!.from) + "#odabrana-sesija");
    const render = (items: typeof sessions) => act(() => root.render(createElement(SubmittedOverview, {
      revision: 3, submittedAt: "2026-11-02T11:00:00.000Z", sessions: items, role, replayHref: "/reprodukcija", children: null,
    })));
    render([]);
    render(sessions);
    const select = host.querySelector("select")!;
    expect(document.activeElement).toBe(select);
    expect(select.selectedIndex).toBe(1);
    expect(select.options[1]!.text).toContain("11:00");
    const prev = host.querySelector<HTMLButtonElement>('[aria-label="Prethodna sesija"]')!;
    const next = host.querySelector<HTMLButtonElement>('[aria-label="Sljedeća sesija"]')!;
    const check = (index: number) => {
      expect(select.selectedIndex).toBe(index);
      expect(prev.disabled).toBe(index === 0);
      expect(next.disabled).toBe(index === 2);
      expect(host.querySelector('[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("Sesija " + (index + 1) + " od 3");
      const query = host.querySelector<HTMLAnchorElement>('a[href*="sesija="]')!.search;
      expect(new URLSearchParams(query).get("sesija")).toBe(sessions[index]!.from);
    };
    check(1);
    act(() => prev.click());
    check(0);
    act(() => next.click());
    act(() => next.click());
    check(2);
    render(sessions.slice(0, 1));
    expect(host.querySelector('[aria-label="Prethodna sesija"]')).toBeNull();
    expect(select.value).toBe(sessions[0]!.from);
  } finally {
    act(() => root.unmount());
    host.remove();
    history.replaceState(null, "", original);
  }
});

it.each(["student", "teacher"] as const)("keeps %s work navigation without attributing later sessions to the submitted version", role => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    act(() => root.render(createElement(SubmittedOverview, {
      revision: 3, submittedAt: "2026-11-08T11:00:00.000Z", role, replayHref: "/reprodukcija", children: null,
      sessions: [{ from: "2026-11-08T10:00:00.000Z", to: "2026-11-08T12:00:00.000Z" }],
    })));
    expect(host.textContent).toContain("Predana verzija V3");
    expect(host.querySelector("select")).toBeNull();
    const href = "/reprodukcija?iz=" + (role === "student" ? "receipt" : "submitted");
    expect(host.querySelector("a")?.getAttribute("href")).toBe(href + "&promjena=0&predano=3");
    expect(host.querySelector("nav a")?.getAttribute("href")).toBe(href);
  } finally {
    act(() => root.unmount());
  }
});

it("says in words that the time is not shown and names no session", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    act(() => root.render(createElement(SubmittedOverview, {
      revision: 3, submittedAt: null, role: "teacher", replayHref: "/reprodukcija", children: null,
      sessions: [{ from: "2026-11-01T08:00:00.000Z", to: "2026-11-01T09:00:00.000Z" }],
    })));
    expect(host.textContent).toContain(HIDDEN_TIME);
    expect(host.querySelector("time")).toBeNull();
    expect(host.textContent).not.toMatch(/20\d\d/);
  } finally {
    act(() => root.unmount());
  }
});
