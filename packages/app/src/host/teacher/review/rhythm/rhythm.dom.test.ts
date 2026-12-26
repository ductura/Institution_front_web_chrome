// @vitest-environment jsdom
// NF5-Q4-RITAM-PREGLED: the raw rhythm as the teacher meets it in "Pregled rada", over stand-in reads.
// Invented work and bursts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../../context";
import ReviewPage from "../../work/review/ReviewPage";
import type { ReviewExtras } from "../../work/review/extras";
import type { ReviewReads } from "../../work/review/read";
import { reviewMessages as review } from "../../work/review/messages.hr";
import { rhythmMessages as t } from "./messages.hr";
import { PAGE_SIZE, type RhythmBurst, type RhythmRead } from "./model";
import type { RhythmCall } from "./read";
import RhythmSection from "./RhythmSection";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOCUMENT = "rad-izmisljeni-r";
const burst = (n: number, gapsMs: readonly number[] = [210, 180, 340]): RhythmBurst => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, gapsMs, recordedAt: "2026-10-20T16:10:00.000Z",
});

describe("Ritam unosa (raw rhythm)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };

  const mount = async (answers: RhythmRead[] | (() => Promise<RhythmRead>)) => {
    const calls: string[] = [];
    const call: RhythmCall = typeof answers === "function" ? answers
      : async (documentId) => { calls.push(documentId); return answers[Math.min(calls.length - 1, answers.length - 1)]!; };
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => { root!.render(h(RhythmSection, { documentId: DOCUMENT, call })); });
    await settle();
    return { el, calls, part: () => el.querySelector<HTMLElement>('[data-part="rhythm"]')! };
  };

  it("shows each burst raw: the time, the number of gaps and the gaps in ms, with no derived measure", async () => {
    const { el, calls, part } = await mount([{ kind: "ready", bursts: [burst(1, [210, 0, 1999]), burst(2, [42])] }]);
    expect(calls).toEqual([DOCUMENT]);
    expect(part().dataset.state).toBe("ready");
    const rows = [...el.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("20.10.2026. u 18:10");
    expect(rows[0]?.textContent).toContain("3");
    expect(el.querySelector("[data-gaps]")?.textContent).toBe("210, 0, 1999 ms");
    expect(el.textContent).toContain("nije dokaz autorstva");
    expect(el.textContent).toContain(t.part);
    expect(el.textContent).toContain(t.usual);
    expect(el.textContent).not.toMatch(/medijan|prosje|brzin|sumnj|neobičn|za pregled/i);
  });

  it("nothing recorded is its own state, not an error and not loading", async () => {
    const { el, part } = await mount([{ kind: "ready", bursts: [] }]);
    expect(part().dataset.state).toBe("ready");
    expect(el.textContent).toContain(t.empty);
    expect(el.textContent).not.toContain(t.usual);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector("table")).toBeNull();
  });

  it("switched off leaves nothing on the page, not even its frame (R-124)", async () => {
    const { el } = await mount([{ kind: "off" }]);
    expect(el.innerHTML).toBe("");
  });

  it("drops the rows and their explanation while another work is being read", async () => {
    const { el } = await mount([{ kind: "ready", bursts: [burst(1)] }]);
    expect(el.textContent).toContain(t.usual);
    const call: RhythmCall = () => new Promise(() => {});
    await act(async () => { root!.render(h(RhythmSection, { documentId: "drugi-rad", call })); });
    expect(el.querySelector("table")).toBeNull();
    expect(el.textContent).not.toContain(t.usual);
    expect(el.textContent).not.toContain(t.empty);
  });

  it("loading says it is loading, never that nothing is recorded", async () => {
    const { el, part } = await mount(() => new Promise<RhythmRead>(() => {}));
    expect(part().dataset.state).toBe("loading");
    expect(el.textContent).not.toContain(t.empty);
  });

  it("an error (also another's work, 404) says so and reads again on retry", async () => {
    const { el, calls, part } = await mount([{ kind: "unavailable" }, { kind: "ready", bursts: [burst(1)] }]);
    expect(part().dataset.state).toBe("unavailable");
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    expect(el.textContent).not.toContain(t.empty);
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click(); });
    await settle();
    expect(calls).toHaveLength(2);
    expect(part().dataset.state).toBe("ready");
    expect(el.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("a signed-out teacher is told to sign in, with no rows", async () => {
    const { el } = await mount([{ kind: "signedOut" }]);
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(t.signedOut);
    expect(el.querySelector("table")).toBeNull();
  });

  it("long records show a page at a time and every burst on request", async () => {
    const { el } = await mount([{ kind: "ready", bursts: Array.from({ length: PAGE_SIZE + 2 }, (_, i) => burst(i)) }]);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(PAGE_SIZE);
    expect(el.textContent).toContain(t.caption(PAGE_SIZE, PAGE_SIZE + 2));
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.more)!.click(); });
    expect(el.querySelectorAll("tbody tr")).toHaveLength(PAGE_SIZE + 2);
    expect([...el.querySelectorAll("button")].some((b) => b.textContent === t.more)).toBe(false);
  });
});

describe("Ritam unosa mounted in Pregled rada", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const HOST = { base: "/aplikacija", page: { path: "/nastavnik/rad/[id]/pregled" }, role: "teacher" } as unknown as HostValue;
  const reads: ReviewReads = {
    header: async () => ({ kind: "ready", header: {
      facts: { studentName: "Student R", assignmentId: "00000000-0000-4000-8000-0000000000a1", state: "predano", previousId: null, nextId: null, receipt: {
        submittedAt: "2026-11-28T15:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", afterDeadline: false, version: 7, record: "continuous",
      } },
      context: { course: "Kolegij R", title: "Ogledni zadatak", workType: "essay", dueAt: "2026-11-30T22:59:00.000Z" },
      grade: "eligible",
    } }),
    summary: async () => ({ kind: "unavailable" }) as never,
    details: async () => ({ kind: "unavailable" }) as never,
    thresholds: async () => ({ kind: "notFound" }),
  };
  const QUIET: ReviewExtras = {
    composition: async () => ({ kind: "empty" }), disputes: async () => ({ kind: "ok", disputes: [] }),
    comments: async () => ({ kind: "ok", threads: [] }), drafts: async () => ({ kind: "ready", drafts: [] }), seen: async () => ({ kind: "ready", items: [] }),
  };

  it("the origin tab reads the rhythm of this work and draws it", async () => {
    window.history.replaceState(null, "", `/aplikacija/nastavnik/rad/${DOCUMENT}/pregled?kartica=podrijetlo`);
    const calls: string[] = [];
    const rhythmCall: RhythmCall = async (id) => { calls.push(id); return { kind: "ready", bursts: [burst(7)] }; };
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => {
      root!.render(h(HostContext.Provider, { value: HOST }, h(ReviewPage, {
        documentId: DOCUMENT, reads, extras: QUIET, rhythmCall, matchCall: async () => ({ kind: "none" as const }),
        provenanceCall: async () => ({ kind: "noMarks" as const }),
      })));
    });
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
    const tab = [...el.querySelectorAll<HTMLElement>('[role="tab"]')].find((b) => b.textContent === review.tabOrigin)!;
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(calls).toContain(DOCUMENT);
    const part = el.querySelector<HTMLElement>('[data-part="rhythm"]');
    expect(part?.dataset.state).toBe("ready");
    expect(part?.querySelectorAll("tbody tr")).toHaveLength(1);
  });
});
