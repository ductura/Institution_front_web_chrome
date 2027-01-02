import { describe, expect, it, vi } from "vitest";

import { REVISION_ZERO_JCS, REVISION_ZERO_SHA256 } from "../../packages/editor-core/src/document/document/revision-zero";
import { FIXTURE_V4 } from "../../packages/editor-core/src/document/document/fixture-v4";
import { canonicalizeJcs } from "../../packages/editor-core/src/document/forensics/jcs";

import {
  LIVE_READ_INTERVAL_MS, LIVE_STATE_HEADER, LIVE_RETRY_MAX_MS, readLiveState as readLive, readTeacherLiveState, startLiveReader,
  type LiveView, type VisibilitySource,
} from "./live-reader";

// WEB-34: ported from Ductus src/client/live-reader.test.ts at 0cdb0f1. The
// read now goes through createApi (live.document.get, /api/v1/live/{id}), so
// every answer carries the content type a JSON route sends, and the request
// is asserted by its URL and headers rather than by the old fetch call.
const ORIGIN = "https://ductura.test";
const readLiveState = (id: string, known: string | null, fetcher: typeof fetch) => readLive(id, known, fetcher, ORIGIN);
const headersOf = (init: RequestInit | undefined) => (init?.headers ?? {}) as Record<string, string>;

const DOC = "izmisljeni-rad-1";

/** Revision zero with one invented sentence in its paragraph, as exact JCS. */
const withText = (text: string): string => {
  const doc = JSON.parse(REVISION_ZERO_JCS) as { nodes: { children: unknown[] }[] };
  doc.nodes[0]!.children = [{ type: "text", text, marks: [] }];
  return canonicalizeJcs(doc);
};
const sha256 = async (text: string) => [...new Uint8Array(
  await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
)].map((b) => b.toString(16).padStart(2, "0")).join("");

const reply = (status: number, body: string | null = null, etag?: string, state?: string) => {
  // An error answer is JSON, as the route sends it; 204 and 304 have no body.
  const sent = body ?? (status >= 400 ? JSON.stringify({ error: "invented" }) : null);
  return new Response(sent, {
    status,
    headers: {
      ...(sent === null ? {} : { "content-type": "application/json" }),
      ...(etag === undefined ? {} : { etag: `"${etag}"` }),
      ...(state === undefined ? {} : { "ductus-live-state": state }),
    },
  });
};

describe("teacher publication", () => {
  const share = (status: number, body: string | null, revision: number) => {
    const response = reply(status, body, REVISION_ZERO_SHA256, "shared");
    response.headers.set("ductus-live-revision", String(revision));
    return response;
  };
  it.each(["shared", "submitted"])("validates the %s snapshot even when its byte hash matches", async state => {
    const read = async (text: string) => {
      const response = reply(200, text, await sha256(text), state);
      response.headers.set("ductus-live-revision", "3");
      if (state === "submitted") response.headers.set("ductus-live-attempt", "1");
      return readTeacherLiveState(DOC, null, async () => response, ORIGIN);
    };
    expect(await read(REVISION_ZERO_JCS)).toMatchObject({ kind: "state", submitted: state === "submitted" });
    const doc = JSON.parse(REVISION_ZERO_JCS) as Record<string, unknown>;
    expect(await read(canonicalizeJcs({ ...doc, nodes: "wrong" }))).toEqual({ kind: "unavailable" });
    delete doc.nodes;
    expect(await read(canonicalizeJcs(doc))).toEqual({ kind: "unavailable" });
  });

  it("verifies shared bytes and recognizes an identical ETag with a new selected revision", async () => {
    expect(await readTeacherLiveState(DOC, null, async () => share(200, REVISION_ZERO_JCS, 3), ORIGIN))
      .toMatchObject({ kind: "state", submitted: false, sharedRevision: 3, hash: REVISION_ZERO_SHA256 });
    const read = vi.fn<typeof fetch>(async () => share(304, null, 4));
    expect(await readTeacherLiveState(DOC, REVISION_ZERO_SHA256, read, ORIGIN))
      .toEqual({ kind: "unchanged", submitted: false, sharedRevision: 4 });
    expect(String(read.mock.calls[0]![0])).toBe(`${ORIGIN}/api/v1/teacher/works/${DOC}/live`);
    expect(headersOf(read.mock.calls[0]![1])).toEqual({ "ductus-protocol": "1", "if-none-match": `"${REVISION_ZERO_SHA256}"` });
  });
  it("does not accept an attempt on a shared revision or fall back on denied access", async () => {
    const invalid = share(304, null, 3);
    invalid.headers.set("ductus-live-attempt", "1");
    expect(await readTeacherLiveState(DOC, REVISION_ZERO_SHA256, async () => invalid, ORIGIN)).toEqual({ kind: "unavailable" });
    const forbidden = vi.fn<typeof fetch>(async () => reply(403));
    expect(await readTeacherLiveState(DOC, null, forbidden, ORIGIN)).toEqual({ kind: "notFound" });
    expect(forbidden).toHaveBeenCalledOnce();
  });
});

describe("readLiveState", () => {
  it("asks the live route without a cookie of its own making and accepts exact JCS whose hash is the ETag", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256));
    const read = await readLiveState("rad/1?x", null, fetcher);
    expect(read).toMatchObject({ kind: "state", hash: REVISION_ZERO_SHA256 });
    expect(read.kind === "state" && read.document.schemaVersion).toBe(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe(`${ORIGIN}/api/v1/live/rad%2F1%3Fx`);
    expect(init).toMatchObject({ method: "GET", credentials: "same-origin", cache: "no-store" });
    expect(headersOf(init)).toEqual({ "ductus-protocol": "1" });
  });

  it("accepts a canonical submitted v4 document only at its exact hash", async () => {
    const bytes = canonicalizeJcs(FIXTURE_V4);
    const hash = await sha256(bytes);
    expect(await readLiveState(DOC, null, async () => reply(200, bytes, hash, "submitted")))
      .toEqual({ kind: "state", document: FIXTURE_V4, hash, submitted: true });
    expect(await readLiveState(DOC, null, async () => reply(200, bytes, REVISION_ZERO_SHA256, "submitted")))
      .toEqual({ kind: "unavailable" });
    const pretty = JSON.stringify(FIXTURE_V4, null, 2);
    const prettyHash = await sha256(pretty);
    expect(await readLiveState(DOC, null, async () => reply(200, pretty, prettyHash, "submitted")))
      .toEqual({ kind: "unavailable" });
  });

  it("reads a proxy-prefixed digest only for the exact canonical document or the held revision", async () => {
    const bytes = canonicalizeJcs(FIXTURE_V4);
    const hash = await sha256(bytes);
    const compressed = (body: string | null, tag = `W/"${hash}"`) => {
      const response = reply(body === null ? 304 : 200, body);
      response.headers.set("etag", tag);
      return response;
    };
    expect(await readLiveState(DOC, null, async () => compressed(bytes)))
      .toEqual({ kind: "state", document: FIXTURE_V4, hash, submitted: false });
    expect(await readLiveState(DOC, hash, async () => compressed(null)))
      .toEqual({ kind: "unchanged", submitted: false });
    expect(await readLiveState(DOC, REVISION_ZERO_SHA256, async () => compressed(null)))
      .toEqual({ kind: "unavailable" });
    expect(await readLiveState(DOC, null, async () => compressed(REVISION_ZERO_JCS)))
      .toEqual({ kind: "unavailable" });
    for (const tag of [`W/${hash}`, `W/W/"${hash}"`, `W/"${hash}x"`]) {
      expect(await readLiveState(DOC, null, async () => compressed(bytes, tag))).toEqual({ kind: "unavailable" });
    }
  });

  it("names the document it already holds and reads 304 for that document as unchanged", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => reply(304, null, REVISION_ZERO_SHA256));
    expect(await readLiveState(DOC, REVISION_ZERO_SHA256, fetcher)).toEqual({ kind: "unchanged", submitted: false });
    expect(headersOf(fetcher.mock.calls[0]![1])).toEqual({ "ductus-protocol": "1", "if-none-match": `"${REVISION_ZERO_SHA256}"` });
  });

  it("never shows a body that is not the exact document the ETag names", async () => {
    const other = withText("Ogledna rečenica.");
    const cases: Response[] = [
      reply(200, other, REVISION_ZERO_SHA256),
      reply(200, REVISION_ZERO_JCS),
      reply(200, REVISION_ZERO_JCS, "ABC"),
      reply(200, JSON.stringify(JSON.parse(REVISION_ZERO_JCS), null, 1), REVISION_ZERO_SHA256),
      reply(200, '{"nodes":[],"schemaVersion":2}', await sha256('{"nodes":[],"schemaVersion":2}')),
      reply(200, "", await sha256("")),
    ];
    for (const response of cases) {
      expect(await readLiveState(DOC, null, async () => response)).toEqual({ kind: "unavailable" });
    }
  });

  it("does not take a 304 as unchanged unless it names the document held", async () => {
    expect(await readLiveState(DOC, null, async () => reply(304, null, REVISION_ZERO_SHA256)))
      .toEqual({ kind: "unavailable" });
    expect(await readLiveState(DOC, "a".repeat(64), async () => reply(304, null, REVISION_ZERO_SHA256)))
      .toEqual({ kind: "unavailable" });
  });

  it.each([
    [204, { kind: "empty" }],
    [401, { kind: "signedOut" }],
    [404, { kind: "notFound" }],
    [403, { kind: "unavailable" }],
    [503, { kind: "unavailable" }],
    [500, { kind: "unavailable" }],
  ])("maps %i", async (status, expected) => {
    expect(await readLiveState(DOC, null, async () => reply(status))).toEqual(expected);
  });

  it("marks the bytes as the submitted revision only on the exact header value (#826 A6)", async () => {
    expect(LIVE_STATE_HEADER).toBe("ductus-live-state");
    const submitted = await readLiveState(DOC, null, async () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256, "submitted"));
    expect(submitted).toMatchObject({ kind: "state", hash: REVISION_ZERO_SHA256, submitted: true });
    expect(await readLiveState(DOC, REVISION_ZERO_SHA256, async () => reply(304, null, REVISION_ZERO_SHA256, "submitted")))
      .toEqual({ kind: "unchanged", submitted: true });
    for (const state of [undefined, "Submitted", "", "submitted, submitted", "live", "SUBMITTED"]) {
      const read = await readLiveState(DOC, null, async () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256, state));
      expect(read).toMatchObject({ kind: "state", submitted: false });
      expect(await readLiveState(DOC, REVISION_ZERO_SHA256, async () => reply(304, null, REVISION_ZERO_SHA256, state)))
        .toEqual({ kind: "unchanged", submitted: false });
    }
  });

  it("never shows submitted bytes that are not the document the ETag names (#826 A4)", async () => {
    const other = withText("Ogledna rečenica.");
    for (const response of [
      reply(200, other, REVISION_ZERO_SHA256, "submitted"),
      reply(200, REVISION_ZERO_JCS, undefined, "submitted"),
    ]) {
      expect(await readLiveState(DOC, null, async () => response)).toEqual({ kind: "unavailable" });
    }
    expect(await readLiveState(DOC, "a".repeat(64), async () => reply(304, null, REVISION_ZERO_SHA256, "submitted")))
      .toEqual({ kind: "unavailable" });
  });

  it("sends nothing for an id the contract refuses (WEB-34)", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => reply(204));
    for (const id of [" rad", "rad ", "", "r\u0000d", "x".repeat(257)]) {
      expect(await readLiveState(id, null, fetcher)).toEqual({ kind: "unavailable" });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reads a failed request as unavailable", async () => {
    expect(await readLiveState(DOC, null, async () => { throw new TypeError("offline"); }))
      .toEqual({ kind: "unavailable" });
  });
});

/** A clock the test advances by hand, and a page whose visibility it sets. */
function harness(responses: (() => Response | Promise<Response>)[]) {
  const timers: { at: number; run: () => void; id: number }[] = [];
  let now = 0;
  let nextId = 0;
  let visible = true;
  let onVisibility: () => void = () => {};
  const views: LiveView[] = [];
  const fetcher = vi.fn<typeof fetch>(async () => {
    const next = responses.shift();
    if (!next) throw new Error("no more responses");
    return next();
  });
  const visibility: VisibilitySource = {
    isVisible: () => visible,
    subscribe: (cb) => { onVisibility = cb; return () => { onVisibility = () => {}; }; },
  };
  const options = {
    documentId: DOC,
    now: () => now,
    baseUrl: ORIGIN,
    onChange: (view: LiveView) => views.push(view),
    fetcher,
    visibility,
    timers: {
      set: (run: () => void, ms: number) => { const id = ++nextId; timers.push({ at: now + ms, run, id }); return id; },
      clear: (id: unknown) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
    },
  };
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return {
    options, views, fetcher, timers,
    /** The delay of the one pending timer, if any. */
    pending: () => (timers.length === 1 ? timers[0]!.at - now : timers.length === 0 ? null : NaN),
    async advance() {
      const t = timers.shift();
      if (!t) throw new Error("no timer");
      now = t.at;
      t.run();
      await new Promise<void>((resolve) => setImmediate(resolve));
    },
    async setVisible(value: boolean) { visible = value; onVisibility(); for (let i = 0; i < 5; i += 1) await flush(); },
    settle: async () => { for (let i = 0; i < 5; i += 1) await flush(); },
  };
}

describe("startLiveReader", () => {
  it("makes 288 conditional and initial reads in the first unchanged hour, then resumes fast on a change", async () => {
    const second = withText("Druga ogledna rečenica.");
    const hash = await sha256(second);
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      ...Array.from({ length: 287 }, () => () => reply(304, null, REVISION_ZERO_SHA256)),
      () => reply(200, second, hash),
    ]);
    const stop = startLiveReader(h.options);
    await vi.waitFor(() => expect(h.pending()).toBe(1000));
    // Include the initial request at t=0, exclude the one at exactly t=3600s.
    while (h.timers[0]!.at < 3_600_000) {
      await h.advance();
      const elapsed = h.options.now();
      expect(h.pending()).toBe(elapsed < 30_000 ? 1000 : elapsed < 180_000 ? 5000 : 15_000);
    }
    expect(h.fetcher).toHaveBeenCalledTimes(288);
    expect(h.views).toHaveLength(1);
    await h.advance();
    await vi.waitFor(() => expect(h.pending()).toBe(1000));
    expect(h.views.at(-1)).toMatchObject({ hash, changedAt: 3_600_000 });
    stop();
  });

  it("slows down on repeated empty reads and restarts fast on focus", async () => {
    const h = harness(Array.from({ length: 32 }, () => () => reply(204)));
    const browser = new EventTarget();
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    vi.stubGlobal("window", browser);
    try {
      const stop = startLiveReader({ ...h.options, visibility: undefined });
      await h.settle();
      for (let i = 0; i < 30; i++) await h.advance();
      expect(h.pending()).toBe(5000);
      browser.dispatchEvent(new Event("focus"));
      expect(h.pending()).toBe(0);
      await h.advance();
      expect(h.pending()).toBe(1000);
      stop();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refreshes once after returning during a pending read and rejects a late answer after sign-out", async () => {
    let release: (response: Response) => void = () => {};
    const deferred = () => new Promise<Response>((resolve) => { release = resolve; });
    const h = harness([deferred, deferred]);
    let current = true;
    const stop = startLiveReader({ ...h.options, current: () => current });
    await h.setVisible(false);
    await h.setVisible(true);
    await h.setVisible(true);
    expect(h.fetcher).toHaveBeenCalledTimes(1);
    release(reply(204));
    await h.settle();
    expect(h.pending()).toBe(0);
    await h.advance();
    current = false;
    release(reply(204));
    await h.settle();
    expect(h.views.at(-1)?.connection).toBe("signedOut");
    expect(h.pending()).toBeNull();
    stop();
  });

  it("reads every second, keeps the shown document on 304 and takes each new one", async () => {
    const second = withText("Ogledna rečenica.");
    const secondHash = await sha256(second);
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      () => reply(304, null, REVISION_ZERO_SHA256),
      () => reply(200, second, secondHash),
    ]);
    const stop = startLiveReader(h.options);
    // A few event-loop turns do not await the real WebCrypto digest.
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live", empty: false });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    await h.advance();
    expect(h.views).toHaveLength(1);
    expect(h.fetcher.mock.calls[1]![1]).toMatchObject({ headers: { "if-none-match": `"${REVISION_ZERO_SHA256}"` } });
    await h.advance();
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: secondHash, connection: "live" });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    stop();
    expect(h.timers).toHaveLength(0);
  });

  it("stamps the first receipt and each later change with the reader's own clock, never on a 304", async () => {
    const second = withText("Druga ogledna rečenica.");
    const secondHash = await sha256(second);
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      () => reply(304, null, REVISION_ZERO_SHA256),
      () => reply(200, second, secondHash),
    ]);
    let clock = 1000;
    startLiveReader({ ...h.options, now: () => clock });
    await vi.waitFor(() => expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, shownAt: 1000 }));
    expect(h.views.at(-1)!.changedAt ?? null).toBeNull();
    clock = 5000;
    await h.advance();
    expect(h.views.at(-1)!.changedAt ?? null).toBeNull();
    clock = 9000;
    await h.advance();
    await vi.waitFor(() => expect(h.views.at(-1)).toMatchObject({ hash: secondHash, shownAt: 1000, changedAt: 9000 }));
  });

  it("keeps the last document through failures and backs off from 2 s doubling to 30 s", async () => {
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      ...Array.from({ length: 6 }, () => () => { throw new TypeError("offline"); }),
      () => reply(304, null, REVISION_ZERO_SHA256),
    ]);
    startLiveReader(h.options);
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live" });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    const delays: (number | null)[] = [];
    for (let i = 0; i < 6; i += 1) {
      await h.advance();
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "retrying" });
      delays.push(h.pending());
    }
    expect(delays).toEqual([2000, 4000, 8000, 16000, LIVE_RETRY_MAX_MS, LIVE_RETRY_MAX_MS]);
    await h.advance();
    expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live" });
    expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
  });

  it("says when nothing is published yet", async () => {
    const h = harness([() => reply(204)]);
    startLiveReader(h.options);
    await h.settle();
    expect(h.views.at(-1)).toEqual({ document: null, hash: null, empty: true, connection: "live", submitted: false });
  });

  it.each([
    [401, "signedOut"],
    [404, "notFound"],
  ])("stops for good on %i", async (status, connection) => {
    const h = harness([() => reply(status)]);
    startLiveReader(h.options);
    await h.settle();
    expect(h.views.at(-1)!.connection).toBe(connection);
    expect(h.timers).toHaveLength(0);
    await h.setVisible(false);
    await h.setVisible(true);
    expect(h.fetcher).toHaveBeenCalledTimes(1);
  });

  it("shows the submitted revision and keeps it through later answers and failures (#826 A5)", async () => {
    const second = withText("Ogledna rečenica.");
    const secondHash = await sha256(second);
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256, "submitted"),
      () => reply(200, second, secondHash),
      () => reply(204),
      () => reply(503),
      () => reply(304, null, REVISION_ZERO_SHA256),
    ]);
    startLiveReader(h.options);
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live", submitted: true });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    await h.advance();
    await vi.waitFor(() => expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS));
    await h.advance();
    await h.advance();
    expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, empty: false, connection: "retrying", submitted: true });
    await h.advance();
    expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, empty: false, connection: "live", submitted: true });
    expect(h.views.every((view) => view.hash === REVISION_ZERO_SHA256 && view.submitted)).toBe(true);
    expect(h.fetcher.mock.calls[1]![1]).toMatchObject({ headers: { "if-none-match": `"${REVISION_ZERO_SHA256}"` } });
  });

  it("marks the live document it holds as submitted when a 304 names it so (#826 A3)", async () => {
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      () => reply(304, null, REVISION_ZERO_SHA256, "submitted"),
    ]);
    startLiveReader(h.options);
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, submitted: false });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    await h.advance();
    expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live", submitted: true });
  });

  it.each([
    [401, "signedOut"],
    [404, "notFound"],
  ])("still stops for good on %i after the submitted revision", async (status, connection) => {
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256, "submitted"),
      () => reply(status),
    ]);
    startLiveReader(h.options);
    await vi.waitFor(() => expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS));
    await h.advance();
    expect(h.views.at(-1)!.connection).toBe(connection);
    expect(h.timers).toHaveLength(0);
  });

  it("sends nothing once the sign-in in this browser has ended", async () => {
    const h = harness([]);
    startLiveReader({ ...h.options, current: () => false });
    await h.settle();
    expect(h.fetcher).not.toHaveBeenCalled();
    expect(h.views.at(-1)!.connection).toBe("signedOut");
  });

  it("pauses while the page is hidden and reads at once when it is shown again", async () => {
    const h = harness([
      () => reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256),
      () => reply(304, null, REVISION_ZERO_SHA256),
    ]);
    startLiveReader(h.options);
    await vi.waitFor(() => {
      expect(h.views.at(-1)).toMatchObject({ hash: REVISION_ZERO_SHA256, connection: "live" });
      expect(h.pending()).toBe(LIVE_READ_INTERVAL_MS);
    });
    await h.setVisible(false);
    await h.advance();
    expect(h.views.at(-1)!.connection).toBe("paused");
    expect(h.timers).toHaveLength(0);
    expect(h.fetcher).toHaveBeenCalledTimes(1);
    await h.setVisible(true);
    expect(h.pending()).toBe(0);
    await h.advance();
    expect(h.fetcher).toHaveBeenCalledTimes(2);
    expect(h.views.at(-1)!.connection).toBe("live");
  });

  it("has one request in flight and ignores an answer that arrives after stop", async () => {
    let release: (r: Response) => void = () => {};
    const h = harness([() => new Promise<Response>((resolve) => { release = resolve; })]);
    const stop = startLiveReader(h.options);
    await h.setVisible(false);
    await h.setVisible(true);
    expect(h.fetcher).toHaveBeenCalledTimes(1);
    stop();
    const digest = vi.spyOn(crypto.subtle, "digest");
    try {
      release(reply(200, REVISION_ZERO_JCS, REVISION_ZERO_SHA256));
      await vi.waitFor(() => expect(digest).toHaveBeenCalledTimes(1));
      await digest.mock.results[0]!.value;
      await h.settle();
      expect(h.views).toEqual([]);
      expect(h.timers).toHaveLength(0);
    } finally {
      digest.mockRestore();
    }
  });
});
