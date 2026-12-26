// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENDED_KEY } from "../../../../../../src/client/session-marks.ts";
import { studentHostHr as t } from "../i18n/messages.hr.ts";

const A = "33333333-3333-4333-8333-333333333333";
const D = "55555555-5555-4555-8555-555555555555";
const page = `/aplikacija/student/radni-prostor/${A}/reprodukcija`;
const tag = "a".repeat(64);
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const me = ok({ sessionTag: tag });
const confirmed = { kind: "potvrdeno", receipt: { payload: { documentId: D } } };

const mock = vi.hoisted(() => ({
  api: vi.fn(), signIn: vi.fn(), receipt: vi.fn(), replay: vi.fn((_props: unknown) => "Ogledni tekst"),
}));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("../../../../../../src/client/api.ts", async (actual) => ({
  ...(await actual<object>()), createApi: () => mock.api, goToSignIn: mock.signIn,
}));
vi.mock("../../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts", async (actual) => ({
  ...(await actual<object>()), readSubmittedWork: mock.receipt,
}));
vi.mock("../../teacher/n09/StudentReplay", () => ({ default: mock.replay }));
const { ReplayPage } = await import("./index");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function end(session: string) {
  localStorage.setItem(ENDED_KEY, JSON.stringify([session]));
  window.dispatchEvent(new StorageEvent("storage", { key: ENDED_KEY }));
}

describe.each([false, true])("student replay with a pinned revision: %s", (submitted) => {
  let root: Root;
  let host: HTMLDivElement;
  const open = () => act(async () => { root.render(h(ReplayPage, { assignmentId: A })); });
  const retry = () => [...host.querySelectorAll("button")].find(b => b.textContent === t.replay.retry);
  function expectProfileOnly() {
    expect(mock.api.mock.calls.map(([id]) => id)).toEqual(["profile.me.get"]);
    expect(mock.receipt).not.toHaveBeenCalled();
    expect(mock.replay).not.toHaveBeenCalled();
  }
  beforeEach(() => {
    vi.clearAllMocks();
    history.replaceState(null, "", page + (submitted ? "?predano=3" : ""));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    mock.receipt.mockResolvedValue(confirmed);
    const answers: Record<string, unknown> = {
      "profile.me.get": me,
      "student.assignments.get": ok({ courses: [{ id: "c", name: "Kolegij", assignments: [{ id: A, title: "Esej", dueAt: null, noticeFirst: false }] }] }),
      "student.mentored-assignments.get": ok({ assignments: [] }),
      "student.assignment-work.get": ok({ assignments: [{ assignmentId: A, workState: submitted ? "submitted" : "in_progress" }] }),
      "student-work.works.get": ok({ works: [{ assignmentId: A, workId: D, state: "in_progress", submittedAt: null, noticeChangedSinceSeen: false }] }),
    };
    mock.api.mockImplementation(async (id: string) => answers[id]);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    localStorage.removeItem(ENDED_KEY);
    history.replaceState(null, "", "/");
  });

  it("returns to the same student page for a 401", async () => {
    mock.api.mockResolvedValueOnce({ ok: false, status: 401 });
    await open();
    expectProfileOnly();
    expect(mock.signIn).toHaveBeenCalledWith(page);
    expect(retry()).toBeUndefined();
  });

  it.each(["network", "invalid tag", "503"])("requires a fresh session on retry after %s", async failure => {
    if (failure === "network") mock.api.mockRejectedValueOnce(new Error("offline"));
    else mock.api.mockResolvedValueOnce(failure === "503" ? { ok: false, status: 503 } : ok({ sessionTag: "!" }));
    await open();
    expectProfileOnly();
    expect(mock.signIn).not.toHaveBeenCalled();
    expect(host.querySelector("[role=alert]")).toBeTruthy();
    await act(async () => { retry()!.click(); });
    expect(mock.api.mock.calls[1]?.[0]).toBe("profile.me.get");
    expect(mock.receipt).toHaveBeenCalledTimes(submitted ? 1 : 0);
    expect(mock.replay.mock.calls.at(-1)?.[0]).toMatchObject({
      documentId: D, session: { tag }, submitted: submitted ? { assignmentId: A, revision: 3 } : undefined,
    });
    act(() => end("b".repeat(64)));
    expect(host.textContent).toContain("Ogledni tekst");
    act(() => end(tag));
    expect(host.textContent).not.toContain("Ogledni tekst");
    expect(host.textContent).toContain(t.replay.ended);
  });

  it("checks a session that ended while waiting for the profile", async () => {
    let finish!: (value: unknown) => void;
    mock.api.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await open();
    expectProfileOnly();
    end(tag);
    await act(async () => { finish(me); });
    expectProfileOnly();
    expect(host.textContent).toContain(t.replay.ended);
  });

  it("discards a late profile after changing assignments", async () => {
    let finish!: (value: unknown) => void;
    mock.api.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await open();
    expectProfileOnly();
    mock.api.mockResolvedValueOnce({ ok: false, status: 503 });
    await act(async () => { root.render(h(ReplayPage, { assignmentId: "44444444-4444-4444-8444-444444444444" })); });
    await act(async () => { finish(me); });
    expect(mock.api.mock.calls.map(([id]) => id)).toEqual(["profile.me.get", "profile.me.get"]);
    expect(mock.receipt).not.toHaveBeenCalled();
    expect(mock.replay).not.toHaveBeenCalled();
    expect(retry()).toBeDefined();
  });

  if (submitted) it("ignores a receipt that arrives after sign-out", async () => {
    let finish!: (value: unknown) => void;
    mock.receipt.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await open();
    expect(mock.receipt).toHaveBeenCalledOnce();
    act(() => end(tag));
    await act(async () => { finish(confirmed); });
    expect(mock.replay).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t.replay.ended);
  });
});
