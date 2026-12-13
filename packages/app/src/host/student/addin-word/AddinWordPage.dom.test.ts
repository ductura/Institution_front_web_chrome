// @vitest-environment jsdom
// PROC-DODATAK-WORD: the student's screen "Poveži dokument iz Worda" in jsdom with a test double for the client.
// Invented identifiers, codes and text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addinWordText as t } from "./messages.hr";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("@/client/api", () => ({ createApi: vi.fn(), goToSignIn: signIn }));
const { default: AddinWordPage, PAIRED_WATCH_MS, WATCH_MS } = await import("./AddinWordPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const A = "11111111-1111-4111-8111-111111111111";
const ok = (body: unknown, status = 200): Answer => ({ ok: true, status, body });
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });
const LINK = { linkId: "l1", source: null, codeExpiresAt: "2026-12-13T10:10:00.000Z", createdAt: "2026-12-13T10:00:00.000Z", pairedAt: null, revokedAt: null };
const PENDING = { ...LINK, state: "pending" };
const PAIRED = { ...LINK, state: "paired", source: "addin_word", pairedAt: "2026-12-13T10:02:00.000Z" };
const REVOKED = { ...PAIRED, state: "revoked", revokedAt: "2026-12-13T11:00:00.000Z" };
const RECORD = { recordId: "r1", linkId: "l1", kind: "snapshot", trigger: "interval", characters: 16, source: "addin_word", receivedAt: "2026-12-13T10:02:01.000Z" };
const EMPTY = { link: null, records: [], recordCount: 0 };

function apiOf(routes: Record<string, (input: { params?: unknown }) => Answer | Error>) {
  const calls: { id: string; input: { params?: unknown; body?: unknown; query?: unknown } }[] = [];
  const fn = vi.fn(async (id: string, input: { params?: unknown }) => {
    calls.push({ id, input });
    const answer = routes[id]!(input);
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { calls, call: () => fn as never };
}

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  signIn.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

let renders = 0;
async function render(call: () => never) {
  // Each render is a new visit of the page (a new key), as a reload would be.
  renders++;
  await act(async () => root.render(h(AddinWordPage, { key: renders, assignmentId: A, call })));
  await act(async () => { await Promise.resolve(); });
}
async function click(name: string | RegExp) {
  const button = [...host.querySelectorAll("button")].find((b) => (typeof name === "string" ? b.textContent === name : name.test(b.textContent ?? "")));
  if (button === undefined) throw new Error(`no button ${String(name)}`);
  await act(async () => button.click());
  await act(async () => { await Promise.resolve(); });
}
const stateText = () => host.querySelector("[data-testid=addin-state]")?.textContent;

describe("Poveži dokument iz Worda", () => {
  it("with no link, says so, explains what is sent and offers a code", async () => {
    const { call, calls } = apiOf({ "student.addin-link.get": () => ok(EMPTY) });
    await render(call);
    expect(host.querySelector("h1")?.textContent).toBe(t.title);
    expect(stateText()).toBe(t.none);
    expect(host.textContent).toContain(t.whatNever);
    expect(host.textContent).toContain(t.whatMarked);
    expect(host.textContent).toContain(t.recordsEmpty);
    expect(calls).toEqual([{ id: "student.addin-link.get", input: { params: { assignmentId: A }, query: {}, body: undefined } }]);
  });

  it("shows the code only from the server's answer, grouped, with its time and steps; nothing before the answer", async () => {
    let link: unknown = null;
    const { call, calls } = apiOf({
      "student.addin-link.get": () => ok({ ...EMPTY, link }),
      "student.addin-link.post": () => { link = PENDING; return ok({ code: "ABCDEFGH", link: PENDING }, 201); },
    });
    await render(call);
    expect(host.querySelector("[data-testid=addin-code]")).toBeNull();
    await click(t.newCode);
    expect(calls.some((c) => c.id === "student.addin-link.post")).toBe(true);
    expect(host.querySelector("[data-testid=addin-code]")?.textContent).toBe("ABCD-EFGH");
    expect(host.textContent).toContain(t.codeSteps);
    expect(stateText()).toBe(t.pending);
  });

  it("while the code is shown, reads the link again and drops the code once Word paired", async () => {
    vi.useFakeTimers();
    let link: unknown = null;
    const { call } = apiOf({
      "student.addin-link.get": () => ok({ link, records: link === PAIRED ? [RECORD] : [], recordCount: link === PAIRED ? 1 : 0 }),
      "student.addin-link.post": () => { link = PENDING; return ok({ code: "ABCDEFGH", link: PENDING }, 201); },
    });
    await render(call);
    await click(t.newCode);
    expect(host.querySelector("[data-testid=addin-code]")).not.toBeNull();
    link = PAIRED;
    await act(async () => { vi.advanceTimersByTime(WATCH_MS); });
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-testid=addin-code]")).toBeNull();
    expect(stateText()).toContain("programa Word");
    expect(host.textContent).toContain(t.sourceWord);
  });

  it("while a document is linked, reads the records again so new snapshots show without a reload", async () => {
    vi.useFakeTimers();
    let records = [RECORD];
    const { call } = apiOf({ "student.addin-link.get": () => ok({ link: PAIRED, records, recordCount: records.length }) });
    await render(call);
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    records = [{ ...RECORD, recordId: "r2" }, RECORD];
    await act(async () => { vi.advanceTimersByTime(PAIRED_WATCH_MS); });
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  it("says a paired link refuses a new code (409), a failure, and never shows a code then", async () => {
    const conflict = apiOf({ "student.addin-link.get": () => ok(EMPTY), "student.addin-link.post": () => fail(409, "conflict") });
    await render(conflict.call);
    await click(t.newCode);
    expect(host.querySelector("[role=alert]")?.textContent).toContain(t.conflict);
    expect(host.querySelector("[data-testid=addin-code]")).toBeNull();
    const broken = apiOf({ "student.addin-link.get": () => ok(EMPTY), "student.addin-link.post": () => new Error("offline") });
    await render(broken.call);
    await click(t.newCode);
    expect(host.textContent).toContain(t.failed);
    expect(host.querySelector("[data-testid=addin-code]")).toBeNull();
  });

  it("ends a paired link only after the confirmation, and then reads it again", async () => {
    let link: unknown = PAIRED;
    const { call, calls } = apiOf({
      "student.addin-link.get": () => ok({ link, records: [RECORD], recordCount: 1 }),
      "student.addin-link.delete": () => { link = null; return ok({ link: REVOKED }); },
    });
    await render(call);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.newCode || b.textContent === t.newCodeAgain)).toBe(false);
    await click(t.end);
    expect(calls.some((c) => c.id === "student.addin-link.delete")).toBe(false);
    expect(host.querySelector("dialog")?.open).toBe(true);
    await click(t.confirmEnd.yes);
    expect(calls.filter((c) => c.id === "student.addin-link.delete")).toHaveLength(1);
    expect(host.textContent).toContain(t.ended);
    expect(stateText()).toBe(t.none);
    // Received records stay readable after the link ended.
    expect(host.textContent).toContain(t.kindSnapshot);
  });

  it("shows the text of a snapshot on demand, and a gone record as gone", async () => {
    const { call, calls } = apiOf({
      "student.addin-link.get": () => ok({ link: PAIRED, records: [RECORD, { ...RECORD, recordId: "r2" }], recordCount: 900 }),
      "student.addin-record.get": (input) => ((input.params as { recordId: string }).recordId === "r1"
        ? ok({ ...RECORD, text: "Izmišljeni uvod.\nDrugi odlomak." }) : fail(404, "not_found")),
    });
    await render(call);
    expect(host.textContent).toContain("Prikazano je 2 najnovijih od 900 zapisa.");
    const [first, second] = [...host.querySelectorAll("button")].filter((b) => b.textContent === t.showText);
    await act(async () => first!.click());
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-testid=addin-text]")?.textContent).toBe("Izmišljeni uvod.\nDrugi odlomak.");
    expect(calls.find((c) => c.id === "student.addin-record.get")?.input.params).toEqual({ assignmentId: A, recordId: "r1" });
    await act(async () => second!.click());
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-testid=addin-text]")?.textContent).toBe(t.textGone);
  });

  it("keeps loading, not found, unavailable and signed out apart", async () => {
    await render(apiOf({ "student.addin-link.get": () => fail(404, "not_found") }).call);
    expect(host.textContent).toContain(t.gone);
    expect(host.textContent).not.toContain(t.none);
    await render(apiOf({ "student.addin-link.get": () => fail(503, "unavailable") }).call);
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.none);
    await render(apiOf({ "student.addin-link.get": () => new Error("offline") }).call);
    expect(host.textContent).toContain(t.unavailable);
    await render(apiOf({ "student.addin-link.get": () => fail(401, "unauthorized") }).call);
    expect(signIn).toHaveBeenCalledWith(`/aplikacija/student/zadatak/${A}/dokument-iz-worda`);
  });

  it("tells a revoked and an expired link apart from no link", async () => {
    await render(apiOf({ "student.addin-link.get": () => ok({ ...EMPTY, link: REVOKED }) }).call);
    expect(stateText()).toMatch(/^Veza je prekinuta /);
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.newCodeAgain)).toBe(true);
    await render(apiOf({ "student.addin-link.get": () => ok({ ...EMPTY, link: { ...PENDING, state: "expired" } }) }).call);
    expect(stateText()).toBe(t.expired);
  });
});
