// @vitest-environment jsdom
// WEB-429-PREDAJA: while the server asks the submission to wait (429, Retry-After), step 4 says
// "Predaja čeka … Pokušavam ponovno za N s" and counts down; it never says "predano" before the server's
// receipt, and leaving the step ends the wait. Invented work, title and deadline only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { endSessions, type SessionMark } from "../../../../../../../src/client/session-marks";
import type { RetryWait, SubmitDeps, SubmitOutcome } from "../../../../../../../src/client/submission";
import { ASSIGNMENT, CONFIRMED, gateServer } from "../summary/declaration-gate.fixture";
import { submitText as t } from "./messages.hr";
import { secondsLeft } from "./retry-wait";
import SubmitStep from "./SubmitStep";

const push = vi.fn();
const submitWork = vi.fn();
const router = { push };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => ({ base: "" }) }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../../../ProblemReportHelp", () => ({ default: () => h("button", { type: "button" }, "Prijavi problem") }));
const device = { newer: false };
vi.mock("./local-hold", () => ({
  deviceHasNewer: async () => device.newer,
  deviceText: async () => ({ kind: device.newer ? "pending" : "clear" }),
  sendLatestFromDevice: async () => ({ documentId: "izmisljeni-dokument-1", revision: 3 }),
}));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({
  ...(await actual<object>()),
  submitWork: (...a: unknown[]) => submitWork(...a),
  readSubmissionState: async () => ({ kind: "none" }),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse("2026-11-30T12:00:00.000Z");
const TAG = "izmisljena-oznaka-sesije-0001";
/** The page's session as profile.me.get gives it; `tags` in turn, the last one after. */
const marks = { tags: [TAG] as (string | null)[], reads: 0 };
const sessionMark = async (): Promise<SessionMark | null> => {
  const tag = marks.tags[Math.min(marks.reads, marks.tags.length - 1)] ?? null;
  marks.reads += 1;
  return tag === null ? null : { tag, at: NOW };
};
let root: Root | null = null;
beforeEach(() => {
  push.mockReset(); submitWork.mockReset(); device.newer = false;
  marks.tags = [TAG]; marks.reads = 0;
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(NOW);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(h(SubmitStep, { assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-12T22:59:00.000Z", declarationGate: gateServer(() => CONFIRMED).read, sessionMark }));
  });
  await settle();
  return host;
}
const button = (host: ParentNode, text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);

/** Sends: submitWork reports a wait of `seconds` and answers only when `answer` is called. */
async function sendIntoWait(host: HTMLElement, seconds: number, latest = false) {
  let answer: (outcome: SubmitOutcome) => void = () => {};
  let deps: SubmitDeps = {};
  submitWork.mockImplementation((_input: unknown, given: SubmitDeps) => {
    deps = given;
    given.onWait?.({ retryAt: Date.now() + seconds * 1000, attempt: 2 } satisfies RetryWait);
    return new Promise<SubmitOutcome>((resolve) => { answer = resolve; });
  });
  await act(async () => { button(host, t.submit)?.click(); });
  await act(async () => { button(document.querySelector("dialog") as HTMLElement, t.submit)?.click(); });
  await settle();
  if (latest) {
    await act(async () => { button(document.querySelector("dialog") as HTMLElement, t.newer.latest)?.click(); });
    await settle();
  }
  return { answer: (o: SubmitOutcome) => answer(o), deps: () => deps };
}

describe("WEB-429-PREDAJA step 4 while the server asks to wait", () => {
  it("says the submission waits and counts down, as a status, never as submitted", async () => {
    const host = await mount();
    await sendIntoWait(host, 7);
    const line = `${t.retryWait.reason} Pokušavam ponovno za 7 s.`;
    const status = [...document.querySelectorAll("[role=status]")].map((n) => n.textContent?.trim());
    expect(status).toContain(line);
    expect(document.querySelector("[role=timer]")?.textContent).toBe("Pokušavam ponovno za 7 s.");
    await act(async () => { vi.advanceTimersByTime(2_000); });
    expect(document.querySelector("[role=timer]")?.textContent).toBe("Pokušavam ponovno za 5 s.");
    expect(document.body.textContent).not.toMatch(/predan[oa]?\b(?! za)/i);
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the wait in the newer-version dialog too, after the newest version was sent first", async () => {
    device.newer = true;
    const host = await mount();
    await sendIntoWait(host, 4, true);
    expect(submitWork).toHaveBeenCalledWith(expect.objectContaining({ revision: 3 }), expect.anything());
    const dialog = document.querySelector("dialog") as HTMLElement;
    expect(dialog.querySelector("[role=timer]")?.textContent).toBe("Pokušavam ponovno za 4 s.");
    expect(dialog.textContent).not.toContain(t.newer.sendingLatest);
  });

  it("goes to the receipt only once the server's answer is predano", async () => {
    const host = await mount();
    const sent = await sendIntoWait(host, 3);
    expect(push).not.toHaveBeenCalled();
    await act(async () => { sent.deps().onWait?.(null); sent.answer({ kind: "predano", receipt: {
      payload: { assignmentId: ASSIGNMENT, documentId: "izmisljeni-dokument-1", revision: 2 },
    } as never }); });
    await settle();
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/predaja/potvrda"));
  });

  it("is 'Predaja u tijeku…' again when the wait is over and the request is on its way", async () => {
    const host = await mount();
    const sent = await sendIntoWait(host, 3);
    await act(async () => { sent.deps().onWait?.(null); });
    expect(document.querySelector("[role=timer]")).toBeNull();
    expect(document.querySelector("dialog")?.textContent).toContain(t.inProgress);
  });

  it("hands submitWork a stop for the wait and the session, and leaving the step stops it", async () => {
    const host = await mount();
    const sent = await sendIntoWait(host, 60);
    const deps = sent.deps();
    expect(deps.signal?.aborted).toBe(false);
    expect(deps.current?.()).toBe(true);
    act(() => root?.unmount());
    root = null;
    expect(deps.signal?.aborted).toBe(true);
    // The step is gone: a late wait report changes nothing and throws nothing.
    expect(() => deps.onWait?.({ retryAt: Date.now() + 1000, attempt: 3 })).not.toThrow();
  });
});

describe("WEB-429-PREDAJA the wait is tied to the session the page is read under (review #1334)", () => {
  it("ends the wait on a sign-out elsewhere though this browser had recorded no session", async () => {
    expect(localStorage.length).toBe(0);
    const host = await mount();
    const sent = await sendIntoWait(host, 60);
    const deps = sent.deps();
    expect(deps.signal?.aborted).toBe(false);
    expect(deps.current?.()).toBe(true);
    // Another tab signs this session out: the record of the ended tag, then the storage event here.
    endSessions(localStorage, [TAG]);
    await act(async () => { globalThis.window.dispatchEvent(new StorageEvent("storage")); });
    expect(deps.signal?.aborted).toBe(true);
    expect(deps.current?.()).toBe(false);
  });

  it("asks the server again before the next request: another person's session is not the page's", async () => {
    marks.tags = [TAG, "izmisljena-oznaka-sesije-0002"];
    const host = await mount();
    const deps = (await sendIntoWait(host, 5)).deps();
    expect(await deps.sameSession?.()).toBe(false);
  });

  it("is still the page's session while the server gives the same tag", async () => {
    const host = await mount();
    const deps = (await sendIntoWait(host, 5)).deps();
    expect(await deps.sameSession?.()).toBe(true);
  });

  it("offers no wait at all while the page's session is not known", async () => {
    marks.tags = [null];
    const host = await mount();
    const deps = (await sendIntoWait(host, 5)).deps();
    expect(deps.signal).toBeUndefined();
    expect(deps.sameSession).toBeUndefined();
  });
});

describe("secondsLeft", () => {
  it.each([[7_000, 7], [6_001, 7], [6_000, 6], [1, 1], [0, 1], [-5_000, 1]])("%i ms is %i s", (ms, s) => {
    expect(secondsLeft(NOW + ms, NOW)).toBe(s);
  });
});
