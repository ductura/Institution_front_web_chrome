// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const call = vi.fn();
const signIn = vi.fn();
vi.mock("@/client/api", () => ({ createApi: () => call, goToSignIn: (...a: unknown[]) => signIn(...a) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "" }) }));

import ActionLog from "./ActionLog";
import { actionLogText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entry = (seq: number, over: Record<string, unknown> = {}) => ({
  seq, at: `2026-12-10T10:0${seq}:00.000Z`, actorKind: "account", actorId: null, actorRole: "teacher", actorName: { givenName: "Ana", familyName: "Izmišljena" },
  systemJob: null, action: "work_read", subjectKind: "work", subjectId: null, requestId: null, sessionId: null, deviceLabel: null, ...over,
});
let host: HTMLDivElement;
let root: Root;
const mount = async () => { await act(async () => root.render(createElement(ActionLog, { here: "/student/moji-radovi" }))); };

beforeEach(() => { call.mockReset(); signIn.mockReset(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("ActionLog", () => {
  it("shows who opened the work and who changed the grade", async () => {
    call.mockResolvedValue({ ok: true, status: 200, body: { entries: [entry(1), entry(2, { action: "grade_changed" })], next: null } });
    await mount();
    expect(host.textContent).toContain("Otvoren vaš rad");
    expect(host.textContent).toContain("Ocjena promijenjena");
    expect(host.textContent).toContain("Ana Izmišljena (nastavnik)");
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.more)).toBe(false);
  });
  it("an empty log says so", async () => {
    call.mockResolvedValue({ ok: true, status: 200, body: { entries: [], next: null } });
    await mount();
    expect(host.textContent).toContain(t.empty);
  });
  it("a failed read says unavailable, never empty, and can be retried", async () => {
    call.mockResolvedValueOnce({ ok: false, status: 503, code: "unavailable" });
    await mount();
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.empty);
    call.mockResolvedValueOnce({ ok: true, status: 200, body: { entries: [entry(1)], next: null } });
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click());
    expect(host.textContent).toContain("Otvoren vaš rad");
  });
  it("older entries are loaded by the cursor and appended", async () => {
    call.mockResolvedValueOnce({ ok: true, status: 200, body: { entries: [entry(5)], next: 5 } });
    await mount();
    call.mockResolvedValueOnce({ ok: true, status: 200, body: { entries: [entry(2, { action: "sessions_viewed" })], next: null } });
    await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.more)!.click());
    expect(call.mock.calls[1]![1].query.after).toBe("5");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(host.textContent).toContain("Pregledane vaše sesije pisanja");
  });
  it("a signed-out answer sends the student to sign in", async () => {
    call.mockResolvedValue({ ok: false, status: 401, code: "unauthorized" });
    await mount();
    expect(signIn).toHaveBeenCalledOnce();
  });
});
