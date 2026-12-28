// @vitest-environment jsdom
// PROC-DODATAK-WORD: the student's screen "Poveži dokument iz Worda" in jsdom with a test double for the client.
// Invented identifiers, codes and text only.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { recordLimitsMessages as limits } from "../../shared/record-limits/messages.hr";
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

function apiOf(routes: Record<string, (input: { params?: unknown }) => Answer | Error | Promise<Answer>>) {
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
async function render(call: (signal?: AbortSignal) => never) {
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
  it("ends with what the record does not see or show, closed until asked for (R-32)", async () => {
    const { call } = apiOf({ "student.addin-link.get": () => ok({ link: PAIRED, records: [RECORD], recordCount: 1 }) });
    await render(call);
    const section = host.querySelector("[data-record-limits]")!;
    expect(section.textContent).toContain(limits.title);
    expect(section.textContent).toContain(limits.person);
    expect(section.hasAttribute("open")).toBe(false);
    // The column beside it already says the add-in never takes the clipboard.
    expect(section.textContent).not.toContain(limits.clipboard);
    expect([...section.querySelectorAll("li")]).toHaveLength(limits.notSeenItems.length + limits.notShownItems.length - 1);
  });

  it("plays only snapshots of this pairing, oldest first, and stops on a manual selection", async () => {
    vi.useFakeTimers();
    const newer = { ...RECORD, recordId: "r2", receivedAt: "2026-12-13T10:03:00.000Z" };
    const records = [newer, { ...RECORD, recordId: "paste", kind: "paste" }, { ...RECORD, recordId: "old", linkId: "other" }, RECORD];
    const reads: string[] = [];
    const { call } = apiOf({
      "student.addin-link.get": () => ok({ link: PAIRED, records, recordCount: 4 }),
      "student.addin-record.get": input => {
        const { recordId } = input.params as { recordId: string };
        reads.push(recordId);
        return ok({ ...(recordId === "r1" ? RECORD : newer), text: "Snimka " + recordId });
      },
    });
    await render(call);
    expect(reads).toEqual([]);
    await click(t.play);
    expect(host.textContent).toContain("Snimka r1");
    await click(t.pause);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(reads).toEqual(["r1"]);
    await click(t.play);
    await act(async () => { await vi.advanceTimersByTimeAsync(2100); });
    expect(reads).toEqual(["r1", "r2"]);
    expect(host.textContent).toContain("Snimka r2");
    await click(t.repeat);
    await click(t.next);
    await click(t.previous);
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(host.textContent).toContain("Snimka r1");
    await click(t.closeSequence);
    expect(host.textContent).not.toContain("Snimka r1");
  });

  it("rejects a snapshot response for another pairing and never plays revoked links", async () => {
    const records = [RECORD, { ...RECORD, recordId: "r2" }];
    const visit = (link: typeof PAIRED | typeof REVOKED) => render(apiOf({
      "student.addin-link.get": () => ok({ link, records, recordCount: 2 }),
      "student.addin-record.get": () => ok({ ...records[1], linkId: "other", text: "Drugi dokument" }),
    }).call);
    await visit(PAIRED);
    await click(t.play);
    expect(host.textContent).not.toContain("Drugi dokument");
    expect(host.textContent).toContain(t.textFailed);
    await visit(REVOKED);
    expect(host.textContent).not.toContain(t.play);
  });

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

  describe("pending Word pairing on staging", () => {
    const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
    const original = location.href;
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(LINK.createdAt));
      dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
      vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    });
    afterEach(() => {
      dom.reconfigure({ url: original });
      vi.restoreAllMocks();
    });
    const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    const visibility = (hidden: boolean) => act(async () => {
      vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const code = () => host.querySelector("[data-testid=addin-code]");
    async function issue() {
      let link: unknown = null;
      const { call, calls } = apiOf({
        "student.addin-link.get": () => link instanceof Error || link instanceof Promise ? link : ok({ ...EMPTY, link }),
        "student.addin-link.post": () => { link = PENDING; return ok({ code: "ABCDEFGH", link }, 201); },
      });
      const signals: AbortSignal[] = [];
      await render(signal => {
        if (signal) signals.push(signal);
        return call();
      });
      await click(t.newCode);
      expect(code()).not.toBeNull();
      return { calls, signals, update: (next: unknown) => { link = next; } };
    }

    it("uses the issuance response until the first scheduled check", async () => {
      const { calls } = await issue();
      await advance(WATCH_MS - 1);
      expect(calls.map(c => c.id)).toEqual(["student.addin-link.get", "student.addin-link.post"]);
      await advance(1);
      expect(calls).toHaveLength(3);
      expect(calls[2]?.id).toBe("student.addin-link.get");
    });

    it.each([-120_000, 120_000])("uses the server lifetime when the device clock is off by %i ms", async (skew) => {
      vi.setSystemTime(Date.parse(LINK.createdAt) + skew);
      const { update } = await issue();
      const lifetime = Date.parse(LINK.codeExpiresAt) - Date.parse(LINK.createdAt);
      await advance(lifetime - WATCH_MS);
      expect(code()).not.toBeNull();
      if (skew > 0) update(PAIRED);
      await advance(WATCH_MS);
      expect(code()).toBeNull();
      if (skew > 0) expect(stateText()).toContain("programa Word");
    });

    it("hides the code at the earliest expiry but follows a delayed issue through its latest expiry", async () => {
      let issued!: (answer: Answer) => void;
      let finish!: (answer: Answer) => void;
      const post = new Promise<Answer>(resolve => { issued = resolve; });
      const read = new Promise<Answer>(resolve => { finish = resolve; });
      let reads = 0;
      const { call } = apiOf({
        "student.addin-link.post": () => post,
        "student.addin-link.get": () => ++reads === 1 ? ok(EMPTY) : reads === 2 ? read : ok({ ...EMPTY, link: PAIRED }),
      });
      await render(call);
      await click(t.newCode);
      await advance(2 * WATCH_MS);
      await act(async () => { issued(ok({ code: "ABCDEFGH", link: PENDING }, 201)); });
      expect(reads).toBe(2);
      await advance(Date.parse(LINK.codeExpiresAt) - Date.now() + 1);
      await act(async () => { finish(ok({ ...EMPTY, link: PENDING })); });
      expect(code()).toBeNull();
      await advance(2 * WATCH_MS);
      expect(stateText()).toContain("programa Word");
    });

    it.each(["pending", "expired", "late", "undated"])("respects a fresh %s check after slow server issuance", async (scenario) => {
      const state = scenario === "expired" ? "expired" : "pending";
      let issueCode!: (answer: Answer) => void;
      const post = new Promise<Answer>(resolve => { issueCode = resolve; });
      let answer: Answer | Promise<Answer> = ok(EMPTY);
      const { call, calls } = apiOf({
        "student.addin-link.post": () => post,
        "student.addin-link.get": () => answer,
      });
      const lifetime = Date.parse(LINK.codeExpiresAt) - Date.parse(LINK.createdAt);
      vi.setSystemTime(Date.parse(LINK.createdAt) + 120_000);
      await render(((_signal?: AbortSignal, report?: (time: number) => void) => {
        if (scenario !== "undated") report?.(Date.parse(LINK.codeExpiresAt) - (scenario === "late" ? 1_000 : 10_000));
        return call();
      }));
      await click(t.newCode);
      await advance(2 * WATCH_MS);
      answer = ok({ ...EMPTY, link: PENDING });
      await act(async () => { issueCode(ok({ code: "ABCDEFGH", link: PENDING }, 201)); });
      await advance(lifetime - 3 * WATCH_MS);
      expect(code()).not.toBeNull();
      let confirm!: (answer: Answer) => void;
      answer = new Promise<Answer>(resolve => { confirm = resolve; });
      await advance(WATCH_MS);
      expect(code()).toBeNull();
      if (scenario === "late") await advance(2_000);
      await act(async () => { confirm(ok({ ...EMPTY, link: { ...PENDING, state } })); });
      expect(Boolean(code())).toBe(scenario === "pending");
      answer = ok({ ...EMPTY, link: PENDING });
      await advance(WATCH_MS);
      expect(Boolean(code())).toBe(scenario === "pending");
      await advance(WATCH_MS);
      expect(code()).toBeNull();
      const count = calls.length;
      await advance(60_000);
      expect(calls).toHaveLength(count);
    });

    it("defers the initial read of a hidden staging page until it is visible", async () => {
      const { calls, call } = apiOf({ "student.addin-link.get": () => ok(EMPTY) });
      await visibility(true);
      await render(call);
      await advance(600_000);
      expect(calls).toHaveLength(0);
      await visibility(false);
      expect(calls).toHaveLength(1);
      await visibility(true);
      await visibility(false);
      expect(calls).toHaveLength(1);
    });

    it("notices pairing in Word after five idle minutes, then lets record polling sleep", async () => {
      const { update, calls } = await issue();
      await advance(300_000);
      update(PAIRED);
      await advance(WATCH_MS);
      expect(code()).toBeNull();
      expect(stateText()).toContain("programa Word");
      await advance(300_000);
      const count = calls.length;
      await advance(PAIRED_WATCH_MS * 2);
      expect(calls).toHaveLength(count);
    });

    it("does not poll hidden tabs and rejects a different pending link on return", async () => {
      const { update, calls } = await issue();
      const count = calls.length;
      await visibility(true);
      await advance(60_000);
      expect(calls).toHaveLength(count);
      update({ ...PENDING, linkId: "another" });
      await visibility(false);
      expect(calls).toHaveLength(count + 1);
      expect(code()).toBeNull();
      await advance(WATCH_MS * 3);
      expect(calls).toHaveLength(count + 1);
    });

    it("does not restore a pre-hide response while the fresh status is pending", async () => {
      let resolveOld!: (answer: Answer) => void;
      let resolveFresh!: (answer: Answer) => void;
      const old = new Promise<Answer>(resolve => { resolveOld = resolve; });
      const fresh = new Promise<Answer>(resolve => { resolveFresh = resolve; });
      let reads = 0;
      const call = () => (async (id: string) => {
        if (id === "student.addin-link.post") return ok({ code: "ABCDEFGH", link: PENDING }, 201);
        reads++;
        if (reads === 1) return ok(EMPTY);
        return reads === 2 ? old : fresh;
      }) as never;
      await render(call);
      await click(t.newCode);
      await advance(WATCH_MS);
      await visibility(true);
      await act(async () => { resolveOld(ok({ ...EMPTY, link: PENDING })); });
      await visibility(false);
      expect(code()).toBeNull();
      await act(async () => { resolveFresh(ok({ ...EMPTY, link: PAIRED })); });
      expect(stateText()).toContain("programa Word");
    });

    it("shows a replacement code when an old check fails during issuance and the next hangs", async () => {
      let issued = false;
      let checks = 0;
      let finish!: (answer: Answer) => void;
      const replacement = new Promise<Answer>(resolve => { finish = resolve; });
      const { call } = apiOf({
        "student.addin-link.get": () => {
          if (!issued) return ok(EMPTY);
          checks++;
          if (checks === 1) return new Error("offline");
          return new Promise<Answer>(() => {});
        },
        "student.addin-link.post": () => {
          if (issued) return replacement;
          issued = true;
          return ok({ code: "ABCDEFGH", link: PENDING }, 201);
        },
      });
      await render(call);
      await click(t.newCode);
      await click(t.newCodeAgain);
      await advance(WATCH_MS);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      await act(async () => { finish(ok({ code: "JKLMNPQR", link: { ...PENDING, linkId: "new" } }, 201)); });
      await advance(WATCH_MS);
      expect(checks).toBe(2);
      expect(code()?.textContent).toContain("JKLM");
    });

    it("shows the issued code immediately and replaces a stalled first check before expiry", async () => {
      let reads = 0;
      let finish!: (answer: Answer) => void;
      const stalled = new Promise<Answer>(resolve => { finish = resolve; });
      const { call } = apiOf({
        "student.addin-link.get": () => {
          reads++;
          if (reads === 1) return ok(EMPTY);
          return reads === 2 ? stalled : ok({ ...EMPTY, link: PAIRED });
        },
        "student.addin-link.post": () => ok({ code: "ABCDEFGH", link: PENDING }, 201),
      });
      const signals: AbortSignal[] = [];
      await render(signal => {
        if (signal) signals.push(signal);
        return call();
      });
      await click(t.newCode);
      expect(code()).not.toBeNull();
      await advance(WATCH_MS);
      await advance(25_000);
      expect(reads).toBe(2);
      await advance(5_000);
      expect(reads).toBe(3);
      expect(signals[1]?.aborted).toBe(true);
      expect(stateText()).toContain("programa Word");
      await act(async () => { finish(ok({ ...EMPTY, link: PENDING })); });
      expect(code()).toBeNull();
      expect(stateText()).toContain("programa Word");
    });

    it.each(["visible", "activity"])("resumes paired records after a transient error on %s", async (resume) => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      update(new Error("offline"));
      await advance(PAIRED_WATCH_MS);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      if (resume === "visible") await visibility(true);
      else await advance(300_000);
      const count = calls.length;
      await advance(60_000);
      expect(calls).toHaveLength(count);
      update(PAIRED);
      if (resume === "visible") await visibility(false);
      else await act(async () => { document.dispatchEvent(new Event("keydown")); });
      expect(calls).toHaveLength(count + 1);
      expect(stateText()).toContain("programa Word");
    });

    it("rechecks a paired request hidden before its timeout and rejects its stale answer", async () => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      await advance(PAIRED_WATCH_MS);
      const count = calls.length;
      await visibility(true);
      await advance(60_000);
      expect(calls).toHaveLength(count);
      update(PAIRED);
      await visibility(false);
      expect(calls).toHaveLength(count + 1);
      await act(async () => { finish(ok(EMPTY)); });
      expect(stateText()).toContain("programa Word");
    });

    async function slowReturn(nearExpiry = false) {
      const session = await issue();
      await visibility(true);
      if (nearExpiry) await advance(Date.parse(PENDING.codeExpiresAt) - Date.now() - WATCH_MS);
      let resolve!: (answer: Answer) => void;
      session.update(new Promise<Answer>(done => { resolve = done; }));
      await visibility(false);
      return { ...session, finish: () => act(async () => { resolve(ok({ ...EMPTY, link: PENDING })); }) };
    }

    it("lets a slow check on return finish before polling again", async () => {
      const { calls, finish, update } = await slowReturn();
      const count = calls.length;
      await advance(WATCH_MS * 2);
      expect(calls).toHaveLength(count);
      expect(code()).toBeNull();
      await finish();
      expect(code()).not.toBeNull();
      update(PAIRED);
      await advance(WATCH_MS);
      expect(stateText()).toContain("programa Word");
    });

    it("removes a visible code on time even while a pending response is delayed", async () => {
      const { calls, update } = await issue();
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now() - 2 * WATCH_MS);
      let resolve!: (answer: Answer) => void;
      update(new Promise<Answer>(done => { resolve = done; }));
      await advance(WATCH_MS);
      expect(code()).not.toBeNull();
      const count = calls.length;
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now());
      expect(code()).toBeNull();
      expect(calls).toHaveLength(count);
      update(PAIRED);
      await act(async () => { resolve(ok({ ...EMPTY, link: PENDING })); });
      await advance(0);
      expect(code()).toBeNull();
      expect(calls).toHaveLength(count + 1);
      expect(stateText()).toContain("programa Word");
    });

    it("queues a fresh expiry check behind a slow read and waits for visibility", async () => {
      const { calls, finish, update } = await slowReturn(true);
      const count = calls.length;
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now());
      expect(calls).toHaveLength(count);
      await visibility(true);
      update(PAIRED);
      await finish();
      expect(code()).toBeNull();
      expect(calls).toHaveLength(count);
      await visibility(false);
      expect(calls).toHaveLength(count + 1);
      expect(stateText()).toContain("programa Word");
    });

    it("retries a timed-out final read only on return, and ignores a late answer", async () => {
      const { calls, update } = await issue();
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now() - WATCH_MS);
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      await advance(WATCH_MS);
      const count = calls.length;
      await visibility(true);
      await advance(60_000);
      expect(calls).toHaveLength(count);
      update(PAIRED);
      await visibility(false);
      expect(calls).toHaveLength(count + 1);
      expect(stateText()).toContain("programa Word");
      await act(async () => { finish(ok(EMPTY)); });
      expect(stateText()).toContain("programa Word");
    });

    it("offers a manual retry if a read hangs across expiry and ignores its late response", async () => {
      const { calls, finish, update } = await slowReturn(true);
      const count = calls.length;
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now());
      await advance(30_000);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      for (let retry = 1; retry <= 2; retry++) {
        await advance(WATCH_MS);
        expect(calls).toHaveLength(count + retry);
        await advance(30_000);
        expect(host.textContent).toContain(besideRetry(t.unavailable));
      }
      await advance(60_000);
      expect(calls).toHaveLength(count + 2);
      update(PAIRED);
      await click(t.retry);
      expect(stateText()).toContain("programa Word");
      await finish();
      expect(stateText()).toContain("programa Word");
      expect(code()).toBeNull();
    });

    it.each(["hidden", "idle"])("invalidates confirmation while %s until a fresh pairing is read", async (pause) => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      await click(t.end);
      if (pause === "hidden") await visibility(true);
      else await advance(300_000);
      expect(host.querySelector("dialog[open]")).toBeNull();
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      if (pause === "hidden") await visibility(false);
      else await act(async () => { document.dispatchEvent(new Event("keydown")); });
      await click(t.end);
      expect(host.querySelector("dialog[open]")).toBeNull();
      await act(async () => { finish(ok({ ...EMPTY, link: { ...PAIRED, linkId: "replacement" } })); });
      await click(t.end);
      expect(host.querySelector("dialog[open]")).not.toBeNull();
      expect(calls.some(c => c.id === "student.addin-link.delete")).toBe(false);
    });

    it("skips a paired poll during the confirmation read and resumes after a failure", async () => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      await advance(PAIRED_WATCH_MS - 1_000);
      await click(t.end);
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      const count = calls.length;
      await click(t.confirmEnd.yes);
      expect(calls.slice(count).map(c => c.id)).toEqual(["student.addin-link.get"]);
      await advance(1_000);
      expect(calls).toHaveLength(count + 1);
      await act(async () => { finish(fail(503, "unavailable")); });
      update(PAIRED);
      await advance(PAIRED_WATCH_MS);
      expect(calls.slice(count).map(c => c.id)).toEqual(["student.addin-link.get", "student.addin-link.get"]);
      expect(stateText()).toContain("programa Word");
    });

    it.each(["changed", "hidden", "failed"])("does not end a link after a %s confirmation check", async (reason) => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      await click(t.end);
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      await click(t.confirmEnd.yes);
      if (reason === "hidden") await visibility(true);
      const link = reason === "changed" ? { ...PAIRED, linkId: "replacement" } : PAIRED;
      await act(async () => { finish(reason === "failed" ? fail(503, "unavailable") : ok({ ...EMPTY, link })); });
      expect(calls.some(c => c.id === "student.addin-link.delete")).toBe(false);
      expect(host.querySelector("dialog[open]")).toBeNull();
    });

    it("keeps an earlier link's snapshot outside the page until the active pairing changes", async () => {
      const earlier = { ...RECORD, linkId: "previous" };
      let answer = ok({ link: PAIRED, records: [earlier], recordCount: 1 });
      const { call } = apiOf({
        "student.addin-link.get": () => answer,
        "student.addin-record.get": () => ok({ ...earlier, text: "Ranija snimka" }),
      });
      await render(call);
      await click(t.showText);
      const newer = { ...RECORD, recordId: "r2" };
      answer = ok({ link: PAIRED, records: [newer], recordCount: 2 });
      await advance(PAIRED_WATCH_MS);
      expect(host.querySelector("[data-testid=addin-text]")?.textContent).toContain("Ranija snimka");
      answer = ok({ link: { ...PAIRED, linkId: "replacement" }, records: [newer], recordCount: 2 });
      await advance(PAIRED_WATCH_MS);
      expect(host.querySelector("[data-testid=addin-text]")).toBeNull();
    });

    it.each(["close", "complete", "replacement"])("keeps a snapshot outside a truncated page until %s", async (reason) => {
      let answer = ok({ link: PAIRED, records: [RECORD], recordCount: 1 });
      const { call, calls } = apiOf({
        "student.addin-link.get": () => answer,
        "student.addin-record.get": () => ok({ ...RECORD, text: "Otvorena snimka" }),
      });
      await render(call);
      await click(t.showText);
      const record = host.querySelector("[data-testid=addin-text]");
      const newer = { ...RECORD, recordId: "r2", receivedAt: "2026-12-13T10:04:00.000Z" };
      answer = ok({ link: PAIRED, records: [newer], recordCount: 2 });
      await advance(PAIRED_WATCH_MS);
      expect(host.querySelector("[data-testid=addin-text]")).toBe(record);
      expect(record?.textContent).toContain("Otvorena snimka");
      expect(calls.filter(c => c.id === "student.addin-record.get")).toHaveLength(1);
      if (reason === "close") await click(t.hideText);
      else {
        answer = reason === "complete"
          ? ok({ link: PAIRED, records: [newer], recordCount: 1 })
          : ok({ link: { ...PAIRED, linkId: "replacement" }, records: [newer], recordCount: 2 });
        await advance(PAIRED_WATCH_MS);
      }
      expect(host.querySelector("[data-testid=addin-text]")).toBeNull();
    });

    it.each(["timeout", "failure"])("keeps the dialog and open record during a paired refresh %s", async (failure) => {
      const paired = ok({ link: PAIRED, records: [RECORD], recordCount: 1 });
      let answer: Answer | Promise<Answer> = paired;
      const { call } = apiOf({
        "student.addin-link.get": () => answer,
        "student.addin-record.get": () => ok({ ...RECORD, text: "Sačuvani tekst" }),
      });
      await render(call);
      await click(t.showText);
      await click(t.end);
      const dialog = host.querySelector("dialog");
      const record = host.querySelector("[data-testid=addin-text]");
      expect(dialog?.open).toBe(true);
      expect(record?.textContent).toContain("Sačuvani tekst");
      let finish!: (answer: Answer) => void;
      const delayed = new Promise<Answer>(resolve => { finish = resolve; });
      answer = failure === "timeout" ? delayed : fail(503, "unavailable");
      await advance(PAIRED_WATCH_MS);
      if (failure === "timeout") await advance(30_000);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      expect(host.querySelector("dialog")).toBe(dialog);
      expect(dialog?.open).toBe(true);
      expect(host.querySelector("[data-testid=addin-text]")).toBe(record);
      await click(t.confirmEnd.no);
      answer = paired;
      await click(t.retry);
      await act(async () => { finish(ok(EMPTY)); });
      expect(host.textContent).not.toContain(besideRetry(t.unavailable));
      expect(host.querySelector("[data-testid=addin-text]")).toBe(record);
      expect(stateText()).toContain("programa Word");
      await click(t.end);
      answer = ok(EMPTY);
      await advance(PAIRED_WATCH_MS);
      expect(host.querySelector("dialog[open]")).toBeNull();
      expect(host.querySelector("[data-testid=addin-text]")).toBeNull();
      expect(stateText()).toBe(t.none);
    });

    it("accepts a slow paired response before a manual retry and resumes record polling", async () => {
      const { calls, update } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      await advance(PAIRED_WATCH_MS);
      const count = calls.length;
      await advance(31_000);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      await act(async () => { finish(ok({ ...EMPTY, link: PAIRED })); });
      expect(stateText()).toContain("programa Word");
      await advance(PAIRED_WATCH_MS);
      expect(calls).toHaveLength(count + 1);
    });

    it("recovers a stalled background refresh after pairing without stacking more reads", async () => {
      const { calls, update, signals } = await issue();
      update(PAIRED);
      await advance(WATCH_MS);
      expect(stateText()).toContain("programa Word");
      let finish!: (answer: Answer) => void;
      update(new Promise<Answer>(resolve => { finish = resolve; }));
      await advance(PAIRED_WATCH_MS);
      const count = calls.length;
      await advance(30_000);
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      const stalled = signals.at(-1);
      expect(stalled?.aborted).toBe(false);
      expect(calls).toHaveLength(count);
      update(PAIRED);
      await advance(PAIRED_WATCH_MS);
      expect(stalled?.aborted).toBe(true);
      expect(calls).toHaveLength(count + 1);
      await act(async () => { finish(ok(EMPTY)); });
      expect(stateText()).toContain("programa Word");
      await advance(PAIRED_WATCH_MS);
      expect(calls).toHaveLength(count + 2);
    });

    it("retires the code at expiry even if the last read still reports pending", async () => {
      const { calls } = await issue();
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now());
      expect(code()).toBeNull();
      const count = calls.length;
      await advance(60_000);
      expect(calls).toHaveLength(count);
    });

    async function failExpiryRead() {
      const session = await issue();
      await advance(Date.parse(PENDING.codeExpiresAt) - Date.now() - WATCH_MS);
      session.update(new Error("offline"));
      await advance(WATCH_MS);
      expect(code()).toBeNull();
      expect(host.textContent).toContain(besideRetry(t.unavailable));
      return session;
    }

    it("recovers a pairing after a failed expiry read without retrying while hidden", async () => {
      const { calls, update } = await failExpiryRead();
      const count = calls.length;
      await visibility(true);
      update(PAIRED);
      await advance(60_000);
      expect(calls).toHaveLength(count);
      await visibility(false);
      expect(calls).toHaveLength(count + 1);
      expect(stateText()).toContain("programa Word");
      expect(code()).toBeNull();
    });

    it("limits expiry retries to two even after returning, then allows a manual retry", async () => {
      const { calls, update } = await failExpiryRead();
      const count = calls.length;
      await advance(WATCH_MS);
      await advance(WATCH_MS);
      expect(calls).toHaveLength(count + 2);
      await visibility(true);
      await visibility(false);
      await advance(60_000);
      expect(calls).toHaveLength(count + 2);
      update(PAIRED);
      await click(t.retry);
      expect(stateText()).toContain("programa Word");
    });

    it("reads just once after a hidden code expired", async () => {
      const { calls, update } = await issue();
      const count = calls.length;
      await visibility(true);
      update({ ...PENDING, state: "expired" });
      await advance(660_000);
      expect(calls).toHaveLength(count);
      await visibility(false);
      expect(stateText()).toBe(t.expired);
      expect(code()).toBeNull();
      await advance(WATCH_MS * 3);
      expect(calls).toHaveLength(count + 1);
    });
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
        ? ok({ ...RECORD, text: "Ogledni uvod.\nDrugi odlomak." }) : fail(404, "not_found")),
    });
    await render(call);
    expect(host.textContent).toContain("Prikazano je 2 najnovijih od 900 zapisa.");
    const [first, second] = [...host.querySelectorAll("button")].filter((b) => b.textContent === t.showText);
    await act(async () => first!.click());
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-testid=addin-text]")?.textContent).toBe("Ogledni uvod.\nDrugi odlomak.");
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
    expect(host.textContent).toContain(besideRetry(t.unavailable));
    expect(host.textContent).not.toContain(t.none);
    await render(apiOf({ "student.addin-link.get": () => new Error("offline") }).call);
    expect(host.textContent).toContain(besideRetry(t.unavailable));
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
