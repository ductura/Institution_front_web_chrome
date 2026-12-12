// @vitest-environment jsdom
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SyllabusPort, SyllabusRead } from "./port";
import { syllabusText as t } from "./messages.hr";
import { Syllabus } from "./Syllabus";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Every id and text below is invented.
const C = "00000000-0000-4000-8000-0000000000c1";
const DOC = { summary: "Uvod u izmišljenu temu.", outcomes: ["Objasniti pojmove.", "Primijeniti metode."],
  units: [{ title: "Uvod", week: 1, hours: 2, description: "Osnovni pojmovi." }, { title: "Metode", week: null, hours: null, description: null }],
  gradingNote: "Ocjena prema bodovima.", source: "teacher" as const, enteredByRole: "holder" as const, enteredAt: "2026-12-01T10:00:00.000Z" };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); });

const port = (r: SyllabusRead): SyllabusPort => ({ read: vi.fn(async () => r) });
const mount = async (p: SyllabusPort) => { await act(async () => root.render(createElement(Syllabus, { courseId: C, port: p }))); };

describe("Syllabus", () => {
  it("draws summary, outcomes, units and the grading note, with no editing control", async () => {
    const p = port({ kind: "ready", syllabus: DOC });
    await mount(p);
    expect(p.read).toHaveBeenCalledWith(C);
    const text = document.body.textContent ?? "";
    for (const s of ["Uvod u izmišljenu temu.", "Objasniti pojmove.", "Osnovni pojmovi.", "1. tjedan, 2 sati", "Ocjena prema bodovima.", "Unio nositelj kolegija"]) expect(text).toContain(s);
    expect(document.querySelectorAll("[data-testid=silabus-cjeline] li")).toHaveLength(2);
    expect(document.querySelector("button, input, textarea")).toBeNull();
    expect(text).not.toContain("null");
  });
  it("leaves out the parts the contract leaves null", async () => {
    await mount(port({ kind: "ready", syllabus: { ...DOC, summary: null, outcomes: [], units: [], gradingNote: null } as never }));
    expect(document.body.textContent).toContain(t.empty);
    expect(document.querySelector("h3")).toBeNull();
  });
  it("says that nothing is entered yet only for an answer with no syllabus", async () => {
    await mount(port({ kind: "none" }));
    expect(document.body.textContent).toContain(t.empty);
  });
  it("a failure is not 'no syllabus': unavailable has an alert and a retry that reads again", async () => {
    let n = 0;
    const p: SyllabusPort = { read: vi.fn(async () => (++n === 1 ? { kind: "unavailable" } : { kind: "ready", syllabus: DOC }) as SyllabusRead) };
    await mount(p);
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    expect(document.body.textContent).not.toContain(t.empty);
    await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click());
    expect(p.read).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain("Uvod u izmišljenu temu.");
  });
  it("another's course (missing) and forbidden each have their own words", async () => {
    await mount(port({ kind: "missing" }));
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.missing);
    await mount(port({ kind: "forbidden" }));
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.forbidden);
  });
  it("has no axe violations", async () => {
    await mount(port({ kind: "ready", syllabus: DOC }));
    const r = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
    expect(r.violations).toEqual([]);
  });
});
