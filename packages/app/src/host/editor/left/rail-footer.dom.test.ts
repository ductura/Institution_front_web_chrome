// @vitest-environment jsdom
// ED-CIJELI (left panel): the rail footer is a button (prototype .rfoot) that opens the "Napredak" section.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { publishSessionGoal } from "../writing-session/session-goal";
import { RailFooter } from "./LeftSectionsHost";
import { storageKey, zagrebDay } from "./left-model";

const status = vi.hoisted(() => ({ words: null as number | null }));

vi.mock("./use-left", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useWorkSnapshot: () => ({ total: 1200 }),
}));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalWordsIfAny: () => status.words,
}));

async function footText(workId?: string, now?: Date): Promise<string> {
  const mount = document.createElement("div");
  document.body.append(mount);
  const root = createRoot(mount);
  await act(async () => { root.render(createElement(RailFooter, { range: { min: 2000, max: 2500 }, dueAt: null, workId, now })); });
  // STUD-2: the button also carries the scope's label, percent and meter; the words line keeps its own element.
  const text = mount.querySelector("button[data-rail-foot] [data-foot-words]")!.textContent!;
  const head = mount.querySelector("button[data-rail-foot] [data-foot-head]")!.textContent!;
  const meter = mount.querySelector<HTMLElement>("button[data-rail-foot] [data-foot-meter] > i")!.style.width;
  await act(async () => { root.unmount(); });
  mount.remove();
  return `${head} | ${meter} | ${text}`;
}

describe("rail footer", () => {
  it("shows the status bar's count of the whole work, headings too, and the chapters' sum only while that is read", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    status.words = 1252;
    expect(await footText()).toBe("Opseg63 % | 63% | 1 252 od 2 000 riječi");
    status.words = null;
    expect(await footText()).toBe("Opseg60 % | 60% | 1 200 od 2 000 riječi");
  });

  // STUD-2 (package `.goal`): a writing session with a word goal turns the meter into "Današnji cilj"; without it, "Opseg".
  it("shows the session's words against its goal as today's goal while a session runs", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    status.words = 1252;
    publishSessionGoal({ written: 320, goal: 1000 });
    try {
      expect(await footText()).toBe("Današnji cilj32 % | 32% | 320 od 1 000 riječi");
      publishSessionGoal({ written: -5, goal: 0 });
      expect(await footText()).toBe("Opseg63 % | 63% | 1 252 od 2 000 riječi");
    } finally {
      publishSessionGoal(null);
      status.words = null;
    }
  });

  // ED-OGL (sample workspace.js `progress`): with a daily goal in "Moj plan", the foot is today's words against it.
  it("shows today's words against the plan's daily goal, counted from the first count of the day", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const now = new Date("2026-12-18T10:00:00Z");
    localStorage.setItem(storageKey("plan", "rad-cilj"), JSON.stringify({ goal: 700 }));
    try {
      // The first visit of the day keeps the count it finds, so nothing is written yet.
      expect(await footText("rad-cilj", now)).toBe("Današnji cilj0 % | 0% | 0 od 700 riječi");
      expect(JSON.parse(localStorage.getItem(storageKey("day-start", "rad-cilj"))!)).toEqual({ day: zagrebDay(now.toISOString()), words: 1200 });
      localStorage.setItem(storageKey("day-start", "rad-cilj"), JSON.stringify({ day: zagrebDay(now.toISOString()), words: 1000 }));
      expect(await footText("rad-cilj", now)).toBe("Današnji cilj29 % | 29% | 200 od 700 riječi");
      // Without a goal in the plan the foot stays the work's scope.
      expect(await footText("rad-bez-cilja", now)).toBe("Opseg60 % | 60% | 1 200 od 2 000 riječi");
    } finally {
      localStorage.clear();
    }
  });

  it("opens the Napredak section when pressed", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement("div");
    host.setAttribute("data-panel-scroll", "");
    // STUD-2: the parts sit inside the package's row "Struktura rada"; pressing the foot opens "Napredak" and that row.
    host.innerHTML = `<div data-rail-sections><details data-rail-group="structure"><summary>Struktura rada</summary><div>`
      + `<details data-rail-section="deadlines"><summary>Rokovi</summary></details>`
      + `<details data-rail-section="progress"><summary>${editorPanelLayoutsHr.leftSections.progress}</summary></details></div></details></div>`;
    document.body.append(host);
    const mount = document.createElement("div");
    host.append(mount);
    const root = createRoot(mount);
    await act(async () => { root.render(createElement(RailFooter, { range: null, dueAt: null })); });
    const button = mount.querySelector<HTMLButtonElement>("button[data-rail-foot]")!;
    expect(button.textContent).toBe("1 200 riječi");
    const [group, other, progress] = Array.from(host.querySelectorAll("details"));
    await act(async () => { button.click(); });
    expect(progress!.open).toBe(true);
    expect(group!.open).toBe(true);
    expect(other!.open).toBe(false);
    await act(async () => { root.unmount(); });
    host.remove();
  });
});
