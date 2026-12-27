// @vitest-environment jsdom
// ED-42: unseen comments and the student’s submitted revisions. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { CommentsHost } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { moreSelect, openMore, pickMore, pressMore } from "./more-window.test-utils";
import { ORIGIN, fakeRoute } from "./fake-route.test";
import { changedBlocks, type MyChangesSnapshot } from "./my-changes";
import { claimDevice } from "@/client/device-forget";

import { readSeen, writeSeen, type SeenStorage } from "./seen-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialogs; the card's Dialog only needs them to open and close.
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const DOC = "doc-demo-1";
const ROUND = `/api/v1/works/${DOC}/submitted-round`;
const KEY = `ductura.comments.seen.${DOC}`;
const SNAPSHOT: MyChangesSnapshot = {
  fromRevision: 2, toRevision: 5, changed: true, blocks: [
    { kind: "paragraph", text: "Ogledni dodani odlomak.", change: "added" },
    { kind: "paragraph", text: "Ogledni uklonjeni odlomak.", change: "removed" },
    { kind: "paragraph", text: "Ogledni isti odlomak.", change: "unchanged" },
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("seen record (ED-42)", () => {
  const memory = (): SeenStorage & { map: Map<string, string> } => {
    const map = new Map<string, string>();
    return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
  };

  it("without a record nothing is new", () => {
    expect(readSeen(memory(), DOC)).toBe(Number.POSITIVE_INFINITY);
    expect(readSeen(null, DOC)).toBe(Number.POSITIVE_INFINITY);
  });

  it("keeps the time of a visit per work", () => {
    const s = memory();
    expect(writeSeen(s, DOC, 1_700_000_000_123.7)).toBe(true);
    expect(readSeen(s, DOC)).toBe(1_700_000_000_123);
    expect(readSeen(s, "drugi-rad")).toBe(Number.POSITIVE_INFINITY);
  });

  it("a broken or garbled store claims nothing", () => {
    const broken: SeenStorage = { getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("off"); } };
    expect(readSeen(broken, DOC)).toBe(Number.POSITIVE_INFINITY);
    expect(writeSeen(broken, DOC, 5)).toBe(false);
    const s = memory();
    s.map.set(KEY, "nije broj");
    expect(readSeen(s, DOC)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe("my changes (ED-42)", () => {
  it("lists only the changed blocks, in the server's order, and counts the rest", () => {
    const { shown, unchanged } = changedBlocks(SNAPSHOT);
    expect(shown.map((b) => b.change)).toEqual(["added", "removed"]);
    expect(unchanged).toBe(1);
  });
});

describe("CommentsHost: Novo and Moje izmjene (ED-42)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); vi.unstubAllGlobals(); });

  const assignmentId = "00000000-0000-4000-8000-0000000000a1";
  const mount = async (read: typeof fetch = async () => json(SNAPSHOT), history?: () => Response) => {
    const route = fakeRoute();
    const fetchImpl: typeof fetch = async (url, init) => {
      if (history && String(url) === ORIGIN + `/api/v1/student/assignments/${assignmentId}/submission/history`) return history();
      if (String(url) === ORIGIN + ROUND) return read(url, init);
      return route.fetchImpl(url, init);
    };
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", fetchImpl);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: DOC, session: null, submitted: false, ...(history ? { notesId: assignmentId } : {}) })); });
    return host;
  };
  const button = (host: HTMLElement, label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;

  const historyOf = (documentId: string) => {
    const vector = vectors.find((v) => v.route === "student.submission-history.get" && v.name === "history")!;
    const body = vector.response.body as { events: { receipt: { payload: object } }[] };
    const submission = body.events[0]!;
    return json({ ...body, events: [{ ...submission, at: "2026-11-20T10:05:00.000Z",
      receipt: { ...submission.receipt, payload: { ...submission.receipt.payload, documentId } } }] });
  };

  it("offers feedback since a confirmed submission separately from the last visit, only on opening the filters", async () => {
    const history = vi.fn(() => historyOf(DOC));
    localStorage.setItem(KEY, String(Date.parse("2026-11-20T10:01:00.000Z")));
    const host = await mount(undefined, history);
    expect(history).not.toHaveBeenCalled();
    await openMore();
    const turn = [...moreSelect(t.moreWindow.turn)!.options].map((o) => o.textContent);
    expect(turn).toContain(t.filters.fresh(2));
    expect(turn).toContain(t.filters.sinceSubmission(1));
    expect(host.textContent).toContain("Rad je ponovno u uređivanju");
    await pickMore(t.moreWindow.turn, "submission");
    expect(host.querySelectorAll("li[data-cid]")).toHaveLength(1);
    expect(host.textContent).toContain("Jasan uvod.");
    await pickMore(t.moreWindow.turn, "new");
    expect(host.querySelectorAll("li[data-cid]")).toHaveLength(2);
    expect(history).toHaveBeenCalledOnce();
  });

  it("never offers a submission filter from another document's receipt", async () => {
    const history = vi.fn(() => historyOf("another-work"));
    await mount(undefined, history);
    await openMore();
    expect(history).toHaveBeenCalledOnce();
    expect(moreSelect(t.moreWindow.turn)?.querySelector('[value="submission"]') ?? null).toBeNull();
  });

  it("marks as new only what the mentor wrote after the last visit", async () => {
    // The mentor's two threads are at 10:05 and 10:10; the last visit was at 10:07.
    localStorage.setItem(KEY, String(Date.parse("2026-11-20T10:07:00.000Z")));
    await mount();
    await openMore();
    const turn = [...moreSelect(t.moreWindow.turn)!.options].map((o) => o.textContent);
    expect(turn).toContain(t.filters.fresh(1));
  });

  it("claims nothing new on the first visit and records the visit once the list is read", async () => {
    const host = await mount();
    await openMore();
    expect(host.textContent).not.toContain(t.filters.fresh(1));
    expect(host.textContent).not.toContain(t.filters.fresh(2));
    expect(Number(localStorage.getItem(KEY))).toBeGreaterThan(0);
  });

  it("keeps what was new marked while the card is open, though the visit is already recorded", async () => {
    const before = Date.parse("2026-11-20T10:07:00.000Z");
    localStorage.setItem(KEY, String(before));
    await mount();
    expect(Number(localStorage.getItem(KEY))).toBeGreaterThan(before);
    await openMore();
    expect([...moreSelect(t.moreWindow.turn)!.options].map((o) => o.textContent)).toContain(t.filters.fresh(1));
  });

  it("writes nothing when the card closes or the page ends, nor for a device that is no longer the same person's", async () => {
    claimDevice("a".repeat(64));
    await mount();
    localStorage.clear();
    window.dispatchEvent(new Event("pagehide"));
    act(() => root?.unmount());
    root = undefined;
    expect(localStorage.length).toBe(0);
  });

  it("writes nothing when the list is read after the device changed hands", async () => {
    claimDevice("a".repeat(64));
    let answer: (response: Response) => void = () => {};
    const slow = new Promise<Response>((done) => { answer = done; });
    const route = fakeRoute();
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", (async (url, init) => { await slow; return route.fetchImpl(url, init); }) as typeof fetch);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: DOC, session: null, submitted: false })); });
    claimDevice("b".repeat(64));
    await act(async () => { answer(json(SNAPSHOT)); await new Promise((done) => setTimeout(done, 20)); });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  const readRound = async (result: () => Response | Promise<Response> = () => json(SNAPSHOT)) => {
    const request = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => result());
    const host = await mount(request);
    await pressMore(t.myChangesMenu);
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.mock.calls[0]?.[0])).toBe(ORIGIN + ROUND);
    expect(request.mock.calls[0]?.[1]?.method).toBe("GET");
    return { host, request };
  };

  it("opens the student's submitted revisions 2–5, excluding the draft", async () => {
    await readRound();
    const list = document.querySelector(`ol[aria-label="${t.myChanges}"]`)!;
    expect(list.closest("dialog")?.textContent).toContain(t.myChangesRange(2, 5));
    expect(list.closest("dialog")?.textContent).not.toContain("verzija 9");
    expect(list.querySelector("ins")?.textContent).toBe("Ogledni dodani odlomak.");
    expect(list.querySelector("del")?.textContent).toBe("Ogledni uklonjeni odlomak.");
    expect(list.textContent).not.toContain("Ogledni isti odlomak.");
    expect(document.body.textContent).toContain(t.myChangesUnchanged(1));
  });

  it.each([
    { fromRevision: null, toRevision: null, expected: t.myChangesNoSubmission },
    { fromRevision: null, toRevision: 5, expected: t.myChangesOneSubmission(5) },
  ])("separates the case without two submissions ($toRevision)", async ({ expected, ...bounds }) => {
    await readRound(() => json({ ...bounds, changed: false, blocks: [] }));
    expect(document.body.textContent).toContain(expected);
    expect(document.body.textContent).not.toContain(t.myChangesNone);
    expect(document.querySelector("dialog ol")).toBeNull();
  });

  it("shows a verified comparison with no changes", async () => {
    await readRound(() => json({ ...SNAPSHOT, changed: false, blocks: [SNAPSHOT.blocks[2]] }));
    expect(document.body.textContent).toContain(t.myChangesRange(2, 5));
    expect(document.body.textContent).toContain(t.myChangesNone);
    expect(document.body.textContent).toContain(t.myChangesUnchanged(1));
    expect(document.querySelector("dialog ins, dialog del")).toBeNull();
  });

  it.each([
    ["old teacher body with live draft 9", { reviewedRevision: 2, currentRevision: 9, changed: true, blocks: SNAPSHOT.blocks }],
    ["mixed body with a draft field", { ...SNAPSHOT, currentRevision: 9 }],
    ["reversed range", { ...SNAPSHOT, fromRevision: 5, toRevision: 2 }],
    ["equal revisions", { ...SNAPSHOT, fromRevision: 5 }],
    ["returning blocks with only one submission", { ...SNAPSHOT, fromRevision: null }],
    ["missing upper boundary", { ...SNAPSHOT, toRevision: null }],
    ["inconsistent changed flag", { ...SNAPSHOT, changed: false }],
  ])("offers retry for %s", async (_case, body) => {
    const { host } = await readRound(() => json(body));
    expect(document.body.textContent).toContain(t.myChangesUnavailable);
    expect(document.querySelector("dialog ins, dialog del")).toBeNull();
    expect(button(host, t.myChangesRetry)).toBeDefined();
  });

  it("asks the reader to sign in again on 401", async () => {
    const { host } = await readRound(() => json({ code: "unauthorized" }, 401));
    expect(document.body.textContent).toContain(t.signedOut);
    expect(button(host, t.myChangesRetry)).toBeUndefined();
  });

  it.each([404, 503, "network"] as const)("retries the same student read after %s", async (failure) => {
    let ready = false;
    const { host, request } = await readRound(() => {
      if (ready) return json(SNAPSHOT);
      if (failure === "network") throw new Error("offline");
      return json({ code: failure === 404 ? "not_found" : "unavailable" }, failure);
    });
    expect(document.body.textContent).toContain(t.myChangesUnavailable);
    ready = true;
    await act(async () => { button(host, t.myChangesRetry)!.click(); });
    expect(request).toHaveBeenCalledTimes(2);
    expect(String(request.mock.calls[1]?.[0])).toBe(ORIGIN + ROUND);
    expect(document.body.textContent).toContain(t.myChangesRange(2, 5));
  });
});
