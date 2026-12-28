// @vitest-environment jsdom
// OPORAVAK-SLANJA: the open sheet is asked before the device (`keepText`); what is submitted, and when the student is
// asked. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ASSIGNMENT, CONFIRMED, gateServer } from "../summary/declaration-gate.fixture";
import type { SheetText } from "../../../../../../../src/components/editor/sheet-text";
import type { DeviceText } from "./local-hold";
import { useSubmit } from "./use-submit";

const push = vi.fn();
const submitWork = vi.fn();
const latest = vi.fn();
const device: { now: DeviceText; revision: number } = { now: { kind: "clear" }, revision: 2 };
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("./local-hold", () => ({ deviceHasNewer: async () => device.now.kind === "pending", deviceText: async () => device.now, sendLatestFromDevice: async () => latest() }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => (await held, { kind: "ready", documentId: "izmisljeni-dokument-1", revision: device.revision, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({
  ...(await actual<object>()),
  submitWork: (...a: unknown[]) => submitWork(...a),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let sheet: SheetText;
/** The answer of the server waits for it. */
let held: Promise<void> | undefined;
let step: ReturnType<typeof useSubmit>;
let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const sent = () => submitWork.mock.calls.map(([input]) => input.revision);
const press = async () => { await act(async () => { void step.submit(); }); await settle(); };
/** The server confirms the newest text as V3. */
const arrives = () => latest.mockImplementation(async () => { device.now = { kind: "clear" }; device.revision = 3; return { documentId: "izmisljeni-dokument-1", revision: 3 }; });

function Step() {
  step = useSubmit({ assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-01T10:00:00.000Z", timing: { kind: "open" },
    declarationGate: gate, attachedConversations: none, readRequirements: requirements, keepText: async () => sheet });
  return null;
}
const gate = gateServer(() => CONFIRMED).read;
const none = async () => null;
const requirements = async () => ({ kind: "unavailable" }) as never;

beforeEach(async () => {
  push.mockReset(); latest.mockReset().mockResolvedValue(null); submitWork.mockReset().mockResolvedValue({ kind: "nepoznato" });
  held = undefined; sheet = "kept"; device.now = { kind: "clear" }; device.revision = 2;
  root = createRoot(document.createElement("div"));
  await act(async () => { root?.render(h(Step)); });
  await settle();
});
afterEach(() => { act(() => root?.unmount()); root = null; });
const open = async () => { await act(async () => { await step.openDialog(); }); await settle(); };

describe("the open sheet before a submission", () => {
  it("a text everyone has is submitted without a word", async () => {
    await open();
    expect([step.unknown, step.unkept, step.dialog]).toEqual([false, false, true]);
    await press();
    expect(sent()).toEqual([2]);
  });

  it("last words only in the sheet: said before the confirmation, and V2 goes only by the student's choice", async () => {
    sheet = "unkept";
    await open();
    expect([step.unkept, step.dialog]).toEqual([true, true]);
    expect(sent()).toEqual([]);
    await press();
    expect(sent()).toEqual([2]);
  });

  it("words lost to the device after the dialog opened are said before anything is sent", async () => {
    await open();
    sheet = "unkept";
    await press();
    expect([step.unkept, step.dialog, step.sending]).toEqual([true, true, false]);
    expect(sent()).toEqual([]);
  });

  it("saved at the second try: the newest text goes to the server first and is what is submitted", async () => {
    sheet = "saved"; device.now = { kind: "pending" }; arrives();
    await open();
    expect(step.unkept).toBe(false);
    sheet = "kept";
    await press();
    expect(sent()).toEqual([3]);
  });

  it("saved but not received: nothing is submitted and the student chooses", async () => {
    sheet = "saved"; device.now = { kind: "pending" };
    await open();
    await press();
    expect(sent()).toEqual([]);
    expect(step.newer).toMatchObject({ notSent: true, confirmed: { revision: 2 } });
  });

  it("saved after the warning: the choice of V2 no longer stands and the student is asked again", async () => {
    sheet = "unkept";
    await open();
    sheet = "saved"; device.now = { kind: "pending" }; arrives();
    await press();
    expect([step.unkept, step.dialog]).toEqual([false, true]);
    expect(sent()).toEqual([]);
    await press();
    expect(sent()).toEqual([3]);
  });

  it("last words only in the sheet beside a text on its way: V2 is not sent past it, the student chooses", async () => {
    sheet = "unkept"; device.now = { kind: "pending" };
    await open();
    expect(step.unkept).toBe(true);
    await press();
    expect(sent()).toEqual([]);
    expect(step.newer).toMatchObject({ notSent: false, confirmed: { revision: 2 } });
    arrives();
    await act(async () => { step.pick("latest"); });
    await settle();
    expect(sent()).toEqual([3]);
  });

  it("last words only in the sheet, and an earlier text arrives after the agreement to V2: the student is asked about V3", async () => {
    sheet = "unkept"; device.now = { kind: "pending" };
    await open();
    device.now = { kind: "clear" }; device.revision = 3;
    await press();
    expect(sent()).toEqual([]);
    expect([step.unkept, step.dialog, step.ready?.revision]).toEqual([true, true, 3]);
    await press();
    expect(sent()).toEqual([3]);
  });

  it("last words only in the sheet beside a text the server refused: both are said, and the server's version goes by choice", async () => {
    sheet = "unkept"; device.now = { kind: "undelivered", words: 9 };
    await open();
    expect([step.asked?.revision, step.unkept]).toEqual([2, true]);
    await act(async () => { await step.chooseText("server"); });
    await settle();
    expect([step.asked, step.unkept, step.dialog]).toEqual([null, true, true]);
    expect(sent()).toEqual([]);
    await press();
    expect(sent()).toEqual([2]);
  });

  it("says that it reads the work before the confirmation, until the answer is here", async () => {
    let answer = () => {};
    held = new Promise<void>((resolve) => { answer = resolve; });
    let opened: Promise<boolean> | undefined;
    act(() => { opened = step.openDialog(); });
    await settle();
    expect([step.opening, step.dialog]).toEqual([true, false]);
    await act(async () => { expect(await step.openDialog()).toBe(false); answer(); await opened; });
    expect([step.opening, step.dialog]).toEqual([false, true]);
  });

  it("text received between the opening and the confirmation is submitted in its own version", async () => {
    device.now = { kind: "pending" };
    await open();
    arrives(); device.now = { kind: "clear" };
    await press();
    expect(sent()).toEqual([3]);
  });

  it("a version the server took after the work was read is the one named and submitted", async () => {
    device.revision = 3;
    await open();
    expect([step.ready?.revision, step.dialog]).toEqual([3, true]);
    await press();
    expect(sent()).toEqual([3]);
  });

  it("a tab that does not write the work says it cannot tell", async () => {
    sheet = "unknown";
    await open();
    expect([step.unknown, step.unkept]).toEqual([true, false]);
  });
});

describe("a server that does not answer", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("opens the confirmation without the state it could not read, and the button is free again", async () => {
    vi.useFakeTimers();
    held = new Promise(() => undefined);
    await act(async () => { void step.openDialog(); await vi.advanceTimersByTimeAsync(9_000); });
    expect([step.opening, step.dialog]).toEqual([true, false]);
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect([step.opening, step.dialog, step.unknown]).toEqual([false, true, true]);
  });

  it("ends a request of the submission at its limit", async () => {
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(limit.signal);
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) => new Promise((_done, fail) => { init.signal!.addEventListener("abort", () => fail(init.signal!.reason)); }));
    await open();
    await press();
    const { api } = submitWork.mock.calls[0]![1] as { api: { fetchImpl: typeof fetch } };
    const answer = api.fetchImpl("/ogledni-zahtjev", { method: "POST" });
    expect(timeout).toHaveBeenLastCalledWith(30_000);
    limit.abort(new DOMException("ogledni istek", "TimeoutError"));
    await expect(answer).rejects.toMatchObject({ name: "TimeoutError" });
  });
});
