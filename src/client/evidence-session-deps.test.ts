// Ported from Ductus 0cdb0f1 (WEB-38 2/2). Requests go through createApi, so
// the routes are full URLs under the contract's prefix on an invented origin,
// and every answer has the contract's shape for its status.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { QueuedTransaction, SyncMeta } from "../../packages/editor-core/src/sync/journal-types";
import { createEvidenceTransport } from "../../packages/editor-core/src/sync/runner/evidence-transport";
import type { FetchLike, OpenedWork } from "./evidence-ingest";
import {
  browserEvidenceSessionDeps, guardedFetch, RESTORE_LABEL_TIMEOUT_MS, SignedOutError, watchClosedBySubmission, type BrowserEvidenceInput,
} from "./evidence-session-deps";


// SKP-8: the tab now starts on protocol "1" unless the client is built with
// NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL=1 (host/editor/evidence-protocol.ts).
// The tests of this file are the protocol "2" path (probe, 426, 202), so they
// run with that flag on, set before any module reads it. Flag off:
// evidence-session-deps.opening.integration.test.ts.
vi.hoisted(() => { process.env.NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL = "1"; });
vi.mock("../../packages/editor-core/src/sync/runner/evidence-transport", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../packages/editor-core/src/sync/runner/evidence-transport")>();
  return { ...actual, createEvidenceTransport: vi.fn(actual.createEvidenceTransport) };
});

const ORIGIN = "https://ductura.example.invalid";
const COMMIT = `${ORIGIN}/api/v1/evidence/commit`;
const OPEN = `${ORIGIN}/api/v1/evidence/open`;
/** The contract takes a UUID; an invented one. */
const ASSIGNMENT = "33333333-3333-4333-8333-333333333333";
beforeAll(() => { vi.stubGlobal("location", { origin: ORIGIN }); });
afterAll(() => { vi.unstubAllGlobals(); });

const source = { navigator: { onLine: false }, addEventListener: () => {}, removeEventListener: () => {} };

function deps() {
  return browserEvidenceSessionDeps({
    journal: {} as BrowserEvidenceInput["journal"],
    documentId: "doc-1",
    assignmentId: ASSIGNMENT,
    current: () => true,
    fetchImpl: async () => new Response(null, { status: 503 }),
    source: source as unknown as BrowserEvidenceInput["source"],
  });
}

describe("browserEvidenceSessionDeps: requests only under the tab's sign-in (F-154)", () => {
  function counted(signedIn: { value: boolean }) {
    const fetchImpl = vi.fn<FetchLike>(async () => new Response(JSON.stringify({ status: "not_found" }), { status: 404 }));
    const built = browserEvidenceSessionDeps({
      journal: {} as BrowserEvidenceInput["journal"],
      documentId: "doc-1",
      assignmentId: ASSIGNMENT,
      current: () => signedIn.value,
      fetchImpl,
      source: source as unknown as BrowserEvidenceInput["source"],
    });
    return { built, fetchImpl };
  }

  it("asks current() before every open and sends nothing once the sign-in ended", async () => {
    const signedIn = { value: true };
    const { built, fetchImpl } = counted(signedIn);
    await built.open();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    signedIn.value = false;
    expect((await built.open()).status).toBe("unavailable");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    signedIn.value = true;
    await built.open();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("the guard rejects with SignedOutError and never calls the fetch", async () => {
    const fetchImpl = vi.fn<FetchLike>();
    await expect(guardedFetch(fetchImpl, () => false)(COMMIT, {})).rejects.toBeInstanceOf(SignedOutError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  // WEB-38: without a transport of its own the guard wraps api.ts's browserTransport.
  it("guards the browser's own transport when no transport is given", async () => {
    const original = globalThis.fetch;
    const browser = vi.fn(async () => Response.json({ status: "not_found" }, { status: 404 }));
    vi.stubGlobal("fetch", browser);
    try {
      const signedIn = { value: false };
      const built = browserEvidenceSessionDeps({
        journal: {} as BrowserEvidenceInput["journal"],
        documentId: "doc-1",
        assignmentId: ASSIGNMENT,
        current: () => signedIn.value,
        source: source as unknown as BrowserEvidenceInput["source"],
      });
      expect((await built.open()).status).toBe("unavailable");
      expect(browser).not.toHaveBeenCalled();
      signedIn.value = true;
      expect((await built.open()).status).toBe("not_found");
      expect(browser).toHaveBeenCalledTimes(1);
      expect(String((browser.mock.calls[0] as unknown[])[0])).toBe(OPEN);
    } finally {
      vi.stubGlobal("fetch", original);
    }
  });
});

describe("browserEvidenceSessionDeps: exact restore annotations under the same sign-in", () => {
  const documentId = "11111111-1111-4111-8111-111111111111";
  const restoreUrl = `${ORIGIN}/api/v1/works/${documentId}/restores`;
  const restoreDeps = (fetchImpl: FetchLike, current: () => boolean) => browserEvidenceSessionDeps({
    journal: {} as BrowserEvidenceInput["journal"], documentId, assignmentId: ASSIGNMENT,
    schemaVersion: 4, current, fetchImpl, source: source as unknown as BrowserEvidenceInput["source"],
  });

  it("sends no restore annotation once the sign-in ended", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => Response.json({ outcome: "recorded", revision: 5 }));
    const built = restoreDeps(fetchImpl, () => false);
    expect(await built.recordRestore!(2, 5)).toBe("retry");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not accept a matching restore response that arrives after the sign-in ended", async () => {
    let signedIn = true;
    let respond!: (response: Response) => void;
    const response = new Promise<Response>((resolve) => { respond = resolve; });
    const fetchImpl = vi.fn<FetchLike>(() => response);
    const built = restoreDeps(fetchImpl, () => signedIn);
    const recording = built.recordRestore!(2, 5);
    await vi.waitFor(() => expect(fetchImpl).toHaveBeenCalledOnce());
    signedIn = false;
    respond(Response.json({ outcome: "recorded", revision: 5 }));
    expect(await recording).toBe("retry");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("accepts the exact restore response while the sign-in remains current and sends only the contracted request", async () => {
    const fetchImpl = vi.fn<FetchLike>(async () => Response.json({ outcome: "already_recorded", revision: 5 }));
    const built = restoreDeps(fetchImpl, () => true);
    expect(built.schemaVersion).toBe(4);
    expect(await built.recordRestore!(2, 5)).toBe("recorded");
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(restoreUrl);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ fromRevision: 2, revision: 5 });
  });

  it("sends one paragraph put back to its own route, with the paragraph named (R-205)", async () => {
    const blockId = "aaaaaaaa-0000-4000-8000-00000000000a";
    const fetchImpl = vi.fn<FetchLike>(async () => Response.json({ outcome: "recorded", revision: 5 }));
    expect(await restoreDeps(fetchImpl, () => true).recordRestore!(2, 5, blockId)).toBe("recorded");
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${ORIGIN}/api/v1/works/${documentId}/paragraph-restores`);
    expect(JSON.parse(String(init.body))).toEqual({ fromRevision: 2, revision: 5, blockId });
  });

  it.each([
    ["no matching revision", () => Response.json({ outcome: "no_matching_revision" })],
    ["404", () => Response.json({ error: "not_found" }, { status: 404 })],
    ["422", () => Response.json({ error: "invalid_input" }, { status: 422 })],
  ])("a label the server will never take (%s) is final, not asked again", async (_name, answer) => {
    const fetchImpl = vi.fn<FetchLike>(async () => answer());
    expect(await restoreDeps(fetchImpl, () => true).recordRestore!(2, 5)).toBe("final");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it.each([
    ["503", () => Response.json({ error: "unavailable" }, { status: 503 })],
    ["a revision other than the asked one", () => Response.json({ outcome: "recorded", revision: 6 })],
  ])("a label the server could not take now (%s) is asked again", async (_name, answer) => {
    const fetchImpl = vi.fn<FetchLike>(async () => answer());
    expect(await restoreDeps(fetchImpl, () => true).recordRestore!(2, 5)).toBe("retry");
  });

  it("bounds an annotation whose transport ignores abort, then allows the same exact target to retry", async () => {
    vi.useFakeTimers();
    try {
      let respond!: (response: Response) => void;
      const stalled = new Promise<Response>((resolve) => { respond = resolve; });
      const fetchImpl = vi.fn<FetchLike>(() => stalled);
      const built = restoreDeps(fetchImpl, () => true);
      let answer: string | undefined;
      const recording = built.recordRestore!(2, 5).then((value) => { answer = value; return value; });
      await vi.advanceTimersByTimeAsync(RESTORE_LABEL_TIMEOUT_MS - 1);
      expect(fetchImpl).toHaveBeenCalledOnce();
      expect(answer).toBeUndefined();
      const firstSignal = fetchImpl.mock.calls[0]![1].signal!;
      expect(firstSignal.aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      expect(await recording).toBe("retry");
      expect(firstSignal.aborted).toBe(true);
      expect(vi.getTimerCount()).toBe(0);

      fetchImpl.mockResolvedValueOnce(Response.json({ outcome: "already_recorded", revision: 5 }));
      expect(await built.recordRestore!(2, 5)).toBe("recorded");
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(fetchImpl.mock.calls.map(([url, init]) => ({ url, method: init.method, body: JSON.parse(String(init.body)) })))
        .toEqual(Array.from({ length: 2 }, () => ({ url: restoreUrl, method: "POST", body: { fromRevision: 2, revision: 5 } })));
      expect(fetchImpl.mock.calls[1]![1].signal!.aborted).toBe(false);
      expect(vi.getTimerCount()).toBe(0);

      // Even if the ignored cancellation eventually produces a valid answer, the expired attempt
      // stays unsuccessful; only the later exact attempt may release its durable intent.
      respond(Response.json({ outcome: "recorded", revision: 5 }));
      await vi.advanceTimersByTimeAsync(0);
      expect(answer).toBe("retry");
    } finally { vi.useRealTimers(); }
  });
});

describe("browserEvidenceSessionDeps: stored profile (Codex #803)", () => {
  it("reads the profile the journal stores, so segments build while open is out of reach", () => {
    const meta = { evidenceProfileId: "profil-1" } as unknown as SyncMeta;
    expect(deps().storedProfile?.(meta)).toBe("profil-1");
  });

  it("gives no profile for a record without one, or no record", () => {
    expect(deps().storedProfile?.({} as unknown as SyncMeta)).toBeNull();
    expect(deps().storedProfile?.(null)).toBeNull();
  });
});

describe("browserEvidenceSessionDeps: the browser's network (WEB-SAVE-STATUS-OFFLINE-UZROK)", () => {
  /** A window whose events are fired by hand; `onLine` follows the last one. */
  function windowLike() {
    const listeners = new Map<string, Set<() => void>>();
    const win = {
      navigator: { onLine: true },
      addEventListener: (type: string, listener: () => void) => {
        listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
      },
      removeEventListener: (type: string, listener: () => void) => { listeners.get(type)?.delete(listener); },
      fire(type: "online" | "offline") {
        win.navigator.onLine = type === "online";
        for (const listener of [...(listeners.get(type) ?? [])]) listener();
      },
      count: (type: string) => listeners.get(type)?.size ?? 0,
    };
    return win;
  }

  it("calls onOffline on the window's offline event only, and lets go of it", () => {
    const win = windowLike();
    const { network } = browserEvidenceSessionDeps({
      journal: {} as BrowserEvidenceInput["journal"],
      documentId: "doc-1",
      assignmentId: ASSIGNMENT,
      current: () => true,
      fetchImpl: async () => new Response(null, { status: 503 }),
      source: win as unknown as BrowserEvidenceInput["source"],
    });
    const offline = vi.fn();
    const online = vi.fn();
    const stopOffline = network.onOffline!(offline);
    const stopOnline = network.onOnline(online);
    win.fire("offline");
    expect(network.online()).toBe(false);
    expect(offline).toHaveBeenCalledTimes(1);
    expect(online).not.toHaveBeenCalled();
    win.fire("online");
    expect(network.online()).toBe(true);
    expect(offline).toHaveBeenCalledTimes(1);
    expect(online).toHaveBeenCalledTimes(1);
    stopOffline();
    stopOnline();
    expect(win.count("offline")).toBe(0);
    expect(win.count("online")).toBe(0);
    win.fire("offline");
    expect(offline).toHaveBeenCalledTimes(1);
  });
});

// F-155: a commit 409 not_accepting is a submission, a version not
// acknowledged or one not open yet; only the server's "submitted" closes.
describe("watchClosedBySubmission (F-155)", () => {
  const notAccepting = async () => Response.json({ status: "not_accepting" }, { status: 409 });

  async function heard(path: string, isSubmitted: () => Promise<boolean>) {
    let asked = 0;
    let fired = 0;
    const closed = watchClosedBySubmission(notAccepting, async () => { asked += 1; return isSubmitted(); });
    closed.watch(() => { fired += 1; });
    const response = await closed.fetchImpl(path, { method: "POST" });
    return { asked, fired, status: response.status, body: await response.json() };
  }

  it("closes by submission only when the server says the work is submitted", async () => {
    expect(await heard(COMMIT, async () => true))
      .toEqual({ asked: 1, fired: 1, status: 409, body: { status: "not_accepting" } });
  });

  it("hears the v4 commit's not_accepting as the commit's (ED-D-VEZA, SRV #1314)", async () => {
    expect(await heard(`${COMMIT}/v4`, async () => true))
      .toEqual({ asked: 1, fired: 1, status: 409, body: { status: "not_accepting" } });
    expect((await heard(`${COMMIT}/v4/x`, async () => true)).asked).toBe(0);
  });

  it("hears the paste commit's not_accepting as the commit's (PASTE-IZVOR)", async () => {
    expect((await heard(`${COMMIT}/paste`, async () => true)).fired).toBe(1);
  });

  it("closes nothing when the server says not submitted or cannot be asked", async () => {
    expect((await heard(COMMIT, async () => false)).fired).toBe(0);
    expect((await heard(COMMIT, async () => { throw new Error("invented outage"); })).fired).toBe(0);
  });

  // Codex r4384309111: an open route that never answers must not hold the
  // commit's answer, or the drain and sign-out waiting on it would hang.
  it("lets the commit answer go on after the time limit when the open route does not answer", async () => {
    let fired = 0;
    const closed = watchClosedBySubmission(notAccepting, () => new Promise<boolean>(() => {}), 20);
    closed.watch(() => { fired += 1; });
    const response = await closed.fetchImpl(COMMIT, { method: "POST" });
    expect(response.status).toBe(409);
    expect(fired).toBe(0);
  });

  it("closes nothing for a late yes that comes after the time limit", async () => {
    let fired = 0;
    let answer: (yes: boolean) => void = () => {};
    const closed = watchClosedBySubmission(notAccepting, () => new Promise<boolean>((resolve) => { answer = resolve; }), 20);
    closed.watch(() => { fired += 1; });
    await closed.fetchImpl(COMMIT, { method: "POST" });
    answer(true);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(fired).toBe(0);
  });

  it("asks nothing for a not_accepting of another route", async () => {
    expect(await heard(OPEN, async () => true))
      .toEqual({ asked: 0, fired: 0, status: 409, body: { status: "not_accepting" } });
  });

  // WEB-38 (#105 review): only the contract's own not_accepting closes; an
  // answer createApi would not read is not asked about, whatever open says.
  it.each([
    ["an unknown field", () => Response.json({ status: "not_accepting", invented: true }, { status: 409 })],
    ["a body that is not JSON", () => new Response("{", { status: 409, headers: { "content-type": "application/json" } })],
    ["no JSON content type", () => new Response(JSON.stringify({ status: "not_accepting" }), { status: 409 })],
    ["another 409 of the contract", () => Response.json({ status: "stale_base", currentRevision: 1, documentHash: "d".repeat(64), headSegmentHash: null, lastSequenceTo: 0 }, { status: 409 })],
  ])("closes nothing and asks nothing for %s", async (_name, answer) => {
    let asked = 0;
    let fired = 0;
    const closed = watchClosedBySubmission(async () => answer(), async () => { asked += 1; return true; });
    closed.watch(() => { fired += 1; });
    expect((await closed.fetchImpl(COMMIT, { method: "POST" })).status).toBe(409);
    expect({ asked, fired }).toEqual({ asked: 0, fired: 0 });
  });

  // WEB-38: the route is known by its path; anything that only looks like it is not.
  it("asks nothing for a path that merely contains the commit route, or an unreadable one", async () => {
    for (const path of [`${COMMIT}/x`, `${ORIGIN}/api/v1/evidence/commitment`, "http://[unreadable"]) {
      expect((await heard(path, async () => true)).asked).toBe(0);
    }
  });
});

// #913 on #914: the open that confirms a submission (F-155) is built on the
// same guarded fetch as every other evidence request (F-154), as in
// browserEvidenceSessionDeps. A sign-in that ends between the commit and that
// open sends nothing more and closes nothing.
describe("F-155 confirmation under the F-154 guard", () => {
  it("sends no confirming open once the tab's sign-in has ended, and closes nothing", async () => {
    const signedIn = { value: true };
    const paths: string[] = [];
    const raw = vi.fn<FetchLike>(async (input) => {
      paths.push(String(input));
      if (input === COMMIT) {
        signedIn.value = false;
        return Response.json({ status: "not_accepting" }, { status: 409 });
      }
      return new Response(JSON.stringify({ status: "opened" }), { status: 200 });
    });
    const guarded = guardedFetch(raw, () => signedIn.value);
    const closed = watchClosedBySubmission(guarded, async () => (await guarded(OPEN, { method: "POST" })).ok);
    let fired = 0;
    closed.watch(() => { fired += 1; });
    const response = await closed.fetchImpl(COMMIT, { method: "POST" });
    expect(response.status).toBe(409);
    expect(paths).toEqual([COMMIT]);
    expect(fired).toBe(0);
  });

  it("the browser deps' open is the guarded one", async () => {
    const raw = vi.fn<FetchLike>();
    const built = browserEvidenceSessionDeps({
      journal: {} as BrowserEvidenceInput["journal"],
      documentId: "doc-1",
      assignmentId: ASSIGNMENT,
      current: () => false,
      fetchImpl: raw,
      source: source as unknown as BrowserEvidenceInput["source"],
    });
    expect((await built.open()).status).toBe("unavailable");
    expect(raw).not.toHaveBeenCalled();
  });
});

describe("DAN-595: one Ductus-Protocol state for the life of the tab (QA c.6730803432)", () => {
  const tx = {
    kind: "EVIDENCE_SEGMENT",
    clientTransactionId: "tx-synthetic-1",
    baseRevision: 0,
    segment: new Uint8Array([1, 2, 3]),
    segmentHash: "0".repeat(64),
    document: new Uint8Array([4, 5, 6]),
    sequenceFrom: 1,
    sequenceTo: 1,
    createdAt: 0,
  } as unknown as QueuedTransaction;

  it("a work opened again without a reload stays on 1 after the tab's 426 and pays no second 426", async () => {
    const protocols: (string | undefined)[] = [];
    const fetchImpl: FetchLike = async (_url, init) => {
      const protocol = (init?.headers as Record<string, string> | undefined)?.["ductus-protocol"];
      protocols.push(protocol);
      return protocol === "2"
        ? Response.json({ status: "upgrade_required" }, { status: 426 })
        : Response.json({ status: "not_found" }, { status: 404 });
    };
    const openOnce = async () => {
      const built = browserEvidenceSessionDeps({
        journal: {} as BrowserEvidenceInput["journal"],
        documentId: "doc-1",
        assignmentId: ASSIGNMENT,
        current: () => true,
        fetchImpl,
        source: source as unknown as BrowserEvidenceInput["source"],
      });
      built.createRunner({} as OpenedWork);
      const transport = vi.mocked(createEvidenceTransport).mock.results.at(-1)?.value as ReturnType<typeof createEvidenceTransport>;
      await transport("doc-1", tx);
    };

    await openOnce();
    expect(protocols).toEqual(["2", "1"]);
    protocols.length = 0;
    // The same tab opens the work again (client-side navigation): a new
    // session, a new runner, a new transport, but the tab already heard 426.
    await openOnce();
    expect(protocols).toEqual(["1"]);
    expect(vi.mocked(createEvidenceTransport)).toHaveBeenCalledTimes(2);
  });
});
