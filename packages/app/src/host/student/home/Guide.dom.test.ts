// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The router's query is the address, as in the app.
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

import { claimDevice, forgetPersonOnDevice } from "../../../../../../src/client/device-forget.ts";
import { introStep } from "../../../../../../src/lib/intro-memory.ts";
import { Guide } from "./Guide";
import { homeText as t } from "./messages.hr";
import { HOME_KEY } from "./stored";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

const mount = async () => { await act(async () => root.render(createElement(Guide))); };
const bubble = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const click = async (name: string) => { await act(async () => button(name)!.click()); };
const remembered = () => JSON.parse(localStorage.getItem(HOME_KEY) ?? "{}");

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
});

describe("the first-visit guide (Daniel 5. 12.)", () => {
  it("opens on the first visit and walks through every step", async () => {
    await mount();
    expect(bubble()?.getAttribute("aria-modal")).toBe("true");
    expect(bubble()?.textContent).toContain(t.desk.introSteps[0]!.title);
    expect(bubble()?.textContent).toContain(`Korak 1 od ${t.desk.introSteps.length}`);
    expect(button(t.desk.introBack)).toBeUndefined();
    for (let step = 1; step < t.desk.introSteps.length; step++) await click(t.desk.introNext);
    expect(bubble()?.textContent).toContain(t.desk.introSteps.at(-1)!.title);
    expect(button(t.desk.introSkip)).toBeUndefined();
    await click(t.desk.introBack);
    expect(bubble()?.textContent).toContain(t.desk.introSteps.at(-2)!.title);
  });

  it("gives the focus to the step heading, not to a button, so no ring shows on open", async () => {
    await mount();
    expect(document.activeElement?.tagName).toBe("H2");
    expect(document.activeElement?.textContent).toBe(t.desk.introSteps[0]!.title);
    await click(t.desk.introNext);
    expect(document.activeElement?.textContent).toBe(t.desk.introSteps[1]!.title);
  });

  it("lights the rail place and puts the bubble beside it", async () => {
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Glavna navigacija");
    const link = document.createElement("a");
    link.href = "/aplikacija/fakultet/demo/student/moji-zadaci";
    link.getBoundingClientRect = () => ({ left: 8, top: 100, right: 48, bottom: 140, width: 40, height: 40, x: 8, y: 100, toJSON: () => ({}) });
    nav.append(link);
    document.body.append(nav);
    await mount();
    expect(bubble()?.dataset.placed).toBe("beside");
    const hole = document.querySelector<HTMLElement>('[aria-hidden="true"]')!;
    expect(hole.hidden).toBe(false);
    expect(hole.style.getPropertyValue("--y")).toBe("96px");
    // The ring is the place's corner (the rail's 5 px here) one padding out.
    expect(hole.style.getPropertyValue("--r")).toBe("9px");
    // The dim is cut round the lit place with the same corner, so it stays sharp under the blur.
    const veil = document.querySelectorAll<HTMLElement>('[aria-hidden="true"]')[1]!;
    expect(veil.style.getPropertyValue("--clip")).toMatch(/^path\(evenodd, "M0 0H\d+V\d+H0ZM13 96/);
    // The next place is not in this rail: the bubble stands in the middle and the whole page dims.
    await click(t.desk.introNext);
    expect(bubble()?.dataset.placed).toBe("centre");
    expect(hole.hidden).toBe(true);
    expect(veil.style.getPropertyValue("--clip")).toBe("");
  });

  it("is remembered once finished and never opens again", async () => {
    await mount();
    for (let step = 1; step < t.desk.introSteps.length; step++) await click(t.desk.introNext);
    await click(t.desk.introDone);
    expect(remembered()).toMatchObject({ intro: "done" });
    expect(bubble()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    await mount();
    expect(bubble()).toBeNull();
  });

  it("is remembered when skipped or closed with Escape", async () => {
    await mount();
    await click(t.desk.introSkip);
    expect(remembered()).toMatchObject({ intro: "done" });
    localStorage.clear();
    act(() => root.unmount());
    root = createRoot(host);
    await mount();
    await act(async () => bubble()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(bubble()).toBeNull();
    expect(remembered()).toMatchObject({ intro: "done" });
  });

  it("opens once more from \"Ponovi vodič\" in Ostalo, and the address loses the query", async () => {
    localStorage.setItem(HOME_KEY, JSON.stringify({ intro: "done" }));
    window.history.replaceState(null, "", "/aplikacija/student/moji-zadaci?vodic=1");
    await mount();
    expect(bubble()?.textContent).toContain(t.desk.introSteps[0]!.title);
    expect(window.location.search).toBe("");
    await click(t.desk.introSkip);
    expect(remembered()).toMatchObject({ intro: "done" });
  });

  it("opens from \"Ponovi vodič\" also when Moji zadaci is already open, from its first step", async () => {
    localStorage.setItem(HOME_KEY, JSON.stringify({ intro: "done" }));
    window.history.replaceState(null, "", "/aplikacija/student/moji-zadaci");
    await mount();
    expect(bubble()).toBeNull();
    window.history.pushState(null, "", "/aplikacija/student/moji-zadaci?vodic=1");
    await mount();
    expect(bubble()?.textContent).toContain(`Korak 1 od ${t.desk.introSteps.length}`);
    expect(window.location.search).toBe("");
    await mount();
    expect(bubble()).not.toBeNull();
  });
});

describe("EF-219, EF-237: going on where the guide was skipped, with as much help as asked", () => {
  const steps = t.desk.introSteps;
  const again = async () => {
    window.history.pushState(null, "", "/aplikacija/student/moji-zadaci?vodic=1");
    await mount();
  };

  it("goes on from the skipped step, and from the top after it was finished", async () => {
    await mount();
    await click(t.desk.introNext);
    await click(t.desk.introNext);
    await click(t.desk.introSkip);
    await again();
    expect(bubble()?.textContent).toContain(`Korak 3 od ${steps.length}`);
    for (let n = 3; n < steps.length; n++) await click(t.desk.introNext);
    await click(t.desk.introDone);
    await again();
    expect(bubble()?.textContent).toContain(`Korak 1 od ${steps.length}`);
  });

  it("offers the choice on the first step only and remembers the short one", async () => {
    await mount();
    expect(button(t.desk.introLevelAll)?.getAttribute("aria-pressed")).toBe("true");
    await click(t.desk.introLevelBasic);
    expect(bubble()?.textContent).toContain("Korak 1 od 3");
    await click(t.desk.introNext);
    expect(button(t.desk.introLevelBasic)).toBeUndefined();
    expect(bubble()?.textContent).toContain(steps[3]!.title);
    await click(t.desk.introSkip);
    await again();
    expect(bubble()?.textContent).toContain("Korak 2 od 3");
  });

  it("never hands one person's place to another on the same browser", async () => {
    const mine = "a".repeat(64);
    claimDevice(mine);
    await mount();
    await click(t.desk.introNext);
    await click(t.desk.introSkip);
    forgetPersonOnDevice();
    claimDevice("b".repeat(64));
    expect(introStep("student")).toBeNull();
    forgetPersonOnDevice();
    claimDevice(mine);
    expect(introStep("student")).toBe(steps[1]!.title);
  });
});
