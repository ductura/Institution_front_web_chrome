// WEB-22 (S: PO-17, B-6, B-8): the closed outcome table of the submission,
// every vector of submission.submit-fourth.post (ARH-E4, the v4
// route of the extract) through createApi, and the reads that wait for contract
// 3.1.0 (TODO(ugovor)) over invented answers. All data is invented.
import { describe, expect, it } from "vitest";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import {
  addNote, NOTE_MAX, readNotes, readRequirements, readSubmissionState, RETRY_ATTEMPTS, RETRY_DEFAULT_MS, RETRY_FLOOR_MS,
  RETRY_MAX_MS, retryDelayMs, submitOutcomeFrom, submitWork, type LocalCall, type RetryWait, type SubmissionReceipt,
  type SubmitDeps, type SubmitInput,
} from "./submission";

const BASE = "https://ductura.example.invalid";
type FakeVector = {
  readonly route: string;
  readonly name: string;
  readonly request: { readonly headers?: Readonly<Record<string, string>> };
  readonly response: { readonly status: number; readonly contentType: string; readonly headers: Readonly<Record<string, string>>; readonly body: unknown };
};
const SUBMIT = (vectors as readonly FakeVector[]).filter((v) => v.route === "submission.submit-fourth.post");
const RECEIPT = (SUBMIT.find((v) => v.name === "submitted")?.response.body as { receipt: SubmissionReceipt }).receipt;
const ASSIGNMENT = RECEIPT.payload.assignmentId;
const SENT: SubmitInput = { assignmentId: ASSIGNMENT, documentId: RECEIPT.payload.documentId, revision: RECEIPT.payload.revision };

type Sent = { url: string; method: string; headers: Headers; body: string };

/** Answers every request with the recorded answer of `vector` (the server's, from the extract's vectors). */
function fakeOf(vector: FakeVector, sent: Sent[]): typeof fetch {
  return async (input, init) => {
    sent.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: String(init?.body ?? "") });
    const { status, contentType, headers, body } = vector.response;
    return new Response(JSON.stringify(body), { status, headers: { ...headers, "content-type": contentType } });
  };
}

function reply(status: number, body: unknown, contentType = "application/json"): typeof fetch {
  return async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": contentType } });
}

function local(status: number, body: unknown, calls: Parameters<LocalCall>[] = []): LocalCall {
  return async (...call) => {
    calls.push(call);
    return status < 400 ? { ok: true, status, body } : { ok: false, status, code: "x" };
  };
}

// The state read that agrees with the already-requested vector (409 revision 6).
const REQUESTED_AT = "2026-12-20T21:14:05.123456Z";
const WAITING = local(200, { state: "ceka", revision: 6, requestedAt: REQUESTED_AT });
const EXPECTED: Readonly<Record<string, object>> = {
  "submitted": { kind: "predano" },
  "submitted-with-message": { kind: "predano" },
  "submitted-empty-message": { kind: "predano" },
  "submitted-after-deadline": { kind: "predano" },
  "submitted-word-min-warning": { kind: "predano", warnings: [{ rule: "word_min", required: 1500, actual: 1499 }] },
  "submitted-word-max-warning": { kind: "predano", warnings: [{ rule: "word_max", required: 3000, actual: 3001 }] },
  "forbidden": { kind: "greska", code: "forbidden" },
  "forbidden-cross-site": { kind: "greska", code: "forbidden" },
  "upgrade-required": { kind: "greska", code: "upgrade_required" },
  "unsupported-media-type": { kind: "greska", code: "unsupported_media_type" },
  "unauthenticated": { kind: "session-expired" },
  "too-large": { kind: "greska", code: "too_large" },
  "timeout": { kind: "nepoznato" },
  "bad-request": { kind: "greska", code: "bad_request" },
  "invalid-unknown-field": { kind: "greska", code: "invalid" },
  "invalid-negative-revision": { kind: "greska", code: "invalid" },
  "invalid-message-too-long": { kind: "greska", code: "invalid" },
  "invalid-message-control": { kind: "greska", code: "invalid" },
  "invalid-message-type": { kind: "greska", code: "invalid" },
  "invalid-kind": { kind: "greska", code: "invalid" },
  "invalid-json": { kind: "greska", code: "invalid" },
  "not-found": { kind: "greska", code: "not_found" },
  "blocked-no-evidence": { kind: "odbijeno", reason: "no_evidence" },
  "blocked-record-mismatch": { kind: "nedovrseno" },
  "stale-revision": { kind: "greska", code: "stale_revision", currentRevision: 9 },
  "already-requested": { kind: "stanje", revision: 6, state: { kind: "ceka", revision: 6, requestedAt: REQUESTED_AT } },
  "not-acknowledged": { kind: "greska", code: "not_acknowledged" },
  "not-open": { kind: "greska", code: "not_open" },
  "declaration-required": { kind: "izjava" },
  "unavailable-signing": { kind: "nepoznato" },
  "unavailable-verification": { kind: "nepoznato" },
};

describe("submitWork over the contract's vectors", () => {
  it("has an outcome for every vector of the route, and no other", () => {
    expect(SUBMIT.map((v) => v.name).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(SUBMIT.map((v) => [v.name, v] as const))("%s", async (name, vector) => {
    const sent: Sent[] = [];
    const outcome = await submitWork(SENT, { local: WAITING, api: { baseUrl: BASE, fetchImpl: fakeOf(vector, sent) } });
    expect(outcome).toMatchObject(EXPECTED[name] ?? { kind: "missing" });
    if (outcome.kind === "predano") expect(outcome.receipt).toEqual((vector.response.body as { receipt: unknown }).receipt);
    expect(sent).toHaveLength(1);
  });
});

describe("submitWork", () => {
  const ok = SUBMIT.find((v) => v.name === "submitted") as FakeVector;

  it("sends exactly the document and the revision, under ductus-protocol 1", async () => {
    const sent: Sent[] = [];
    await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: fakeOf(ok, sent) } });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(`${BASE}/api/v1/submission/v4`);
    expect(sent[0]?.method).toBe("POST");
    expect(sent[0]?.headers.get("ductus-protocol")).toBe("1");
    expect(JSON.parse(sent[0]?.body ?? "")).toEqual({ documentId: SENT.documentId, revision: SENT.revision });
  });

  it("sends nothing once the session has ended here", async () => {
    const sent: Sent[] = [];
    expect(await submitWork(SENT, { current: () => false, api: { baseUrl: BASE, fetchImpl: fakeOf(ok, sent) } }))
      .toEqual({ kind: "session-expired" });
    expect(sent).toHaveLength(0);
  });

  it("sends nothing the contract refuses", async () => {
    const sent: Sent[] = [];
    const outcome = await submitWork({ ...SENT, revision: -1 }, { api: { baseUrl: BASE, fetchImpl: fakeOf(ok, sent) } });
    expect(outcome).toEqual({ kind: "greska", code: "client_rejected" });
    expect(sent).toHaveLength(0);
  });

  it("is nepoznato, never a throw, when the connection breaks", async () => {
    const broken: typeof fetch = async () => { throw new TypeError("network"); };
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: broken } })).toEqual({ kind: "nepoznato" });
  });

  it("names no warning when the server sent none, and refuses a warning out of the contract's shape", async () => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: fakeOf(ok, []) } })).not.toHaveProperty("warnings");
    for (const warnings of [[], [{ rule: "word_min", required: 10 }], [{ rule: "sources_min", required: 3, actual: 0 }]]) {
      expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(200, { status: "submitted", receipt: RECEIPT, warnings, message: null }) } }))
        .toEqual({ kind: "nepoznato" });
    }
  });

  const submitted = (receipt: unknown) => ({ status: "submitted", receipt, message: null });
  it.each([
    ["an extra field in the receipt", submitted({ ...RECEIPT, extra: 1 })],
    ["an extra field in the payload", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, keyId: "k" } })],
    ["an extra field beside the receipt", { ...submitted(RECEIPT), note: "x" }],
    ["a v1 receipt", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, receiptSchema: "ductus-submission-receipt-v1" } })],
    ["another revision", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, revision: 6 } })],
    ["another document", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, documentId: "izmisljeni-rad-0002" } })],
    ["another assignment", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, assignmentId: "00000000-0000-4000-8000-0000000000a2" } })],
    ["no receipt", { status: "submitted", message: null }],
    ["a signing time on no real day", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, signedAt: "2026-13-40T25:61:61.123456Z" } })],
    ["a deadline on 31 November", submitted({ ...RECEIPT, payload: { ...RECEIPT.payload, dueAt: "2026-11-31T22:59:00.000000Z" } })],
  ])("a 200 with %s is nepoznato, never predano", async (_, body) => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(200, body) } })).toEqual({ kind: "nepoznato" });
  });

  it("names the assignment in any case of its id", async () => {
    const outcome = await submitWork({ ...SENT, assignmentId: ASSIGNMENT.toUpperCase() }, {
      api: { baseUrl: BASE, fetchImpl: reply(200, submitted(RECEIPT)) },
    });
    expect(outcome.kind).toBe("predano");
  });

  it.each([
    [200, "not json", "application/json"],
    [409, { status: "blocked", reason: "something_new" }, "application/json"],
    [409, { status: "something_new" }, "application/json"],
    [409, { status: "already_requested" }, "application/json"],
    [500, { status: "internal" }, "application/json"],
    [502, "<html></html>", "text/html"],
  ] as const)("%i %j is nepoznato", async (status, body, type) => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(status, body, type) } })).toEqual({ kind: "nepoznato" });
  });

  describe("on already_requested (409 revision 6)", () => {
    const vector = SUBMIT.find((v) => v.name === "already-requested") as FakeVector;
    const api = { baseUrl: BASE, fetchImpl: fakeOf(vector, []) };
    const six = { ...RECEIPT, payload: { ...RECEIPT.payload, revision: 6 } };

    it("reads the state of this assignment and keeps a receipt for revision 6 of the document sent", async () => {
      const calls: Parameters<LocalCall>[] = [];
      expect(await submitWork(SENT, { api, local: local(200, { state: "potvrdeno", receipt: six }, calls) }))
        .toEqual({ kind: "stanje", revision: 6, state: { kind: "potvrdeno", receipt: six } });
      expect(calls).toEqual([["student.submission.get", { params: { assignmentId: ASSIGNMENT } }]]);
    });

    it.each([
      ["none", { state: "none" }],
      ["ceka for revision 4", { state: "ceka", revision: 4, requestedAt: REQUESTED_AT }],
      ["ceka for revision 7", { state: "ceka", revision: 7, requestedAt: REQUESTED_AT }],
      ["potvrdeno for revision 4", { state: "potvrdeno", receipt: { ...RECEIPT, payload: { ...RECEIPT.payload, revision: 4 } } }],
      ["potvrdeno for the revision sent, not the one held", { state: "potvrdeno", receipt: RECEIPT }],
      ["potvrdeno for another document", { state: "potvrdeno", receipt: { ...six, payload: { ...six.payload, documentId: "izmisljeni-rad-0002" } } }],
      ["an answer out of shape", { state: "ceka", revision: 6 }],
      ["ceka at a time that is no date", { state: "ceka", revision: 6, requestedAt: "2026-13-40T25:61:61.123456Z" }],
      ["ceka on 30 February", { state: "ceka", revision: 6, requestedAt: "2026-02-30T10:00:00.000000Z" }],
    ])("is nepoznato, never not submitted, when the read gives %s", async (_, body) => {
      expect(await submitWork(SENT, { api, local: local(200, body) })).toEqual({ kind: "nepoznato" });
    });

    it.each([[404, { kind: "nepoznato" }], [503, { kind: "nepoznato" }], [401, { kind: "session-expired" }]])(
      "a read answered %i is %j", async (status, outcome) => {
        expect(await submitWork(SENT, { api, local: local(status, null) })).toEqual(outcome);
      },
    );

    it("sends no read once the session ended while the submission was on its way", async () => {
      const calls: Parameters<LocalCall>[] = [];
      let live = true;
      const ending: typeof fetch = async (url, init) => {
        const answer = await fakeOf(vector, [])(url, init);
        live = false;
        return answer;
      };
      const outcome = await submitWork(SENT, {
        current: () => live, api: { baseUrl: BASE, fetchImpl: ending }, local: local(200, { state: "ceka", revision: 6, requestedAt: REQUESTED_AT }, calls),
      });
      expect(outcome).toEqual({ kind: "session-expired" });
      expect(calls).toHaveLength(0);
    });

    it("is nepoznato without a reader", async () => {
      expect(await submitWork(SENT, { api })).toEqual({ kind: "nepoznato" });
    });
  });

  // R-203: the server records the work first and signs its receipt later, and answers 503 in between.
  describe("on a 503", () => {
    const at = (status: number) => ({ baseUrl: BASE, fetchImpl: reply(status, { status: "unavailable" }) });
    const waiting = { state: "ceka", revision: SENT.revision, requestedAt: REQUESTED_AT };

    it("is the recorded submission when the state names the revision sent", async () => {
      const calls: Parameters<LocalCall>[] = [];
      expect(await submitWork(SENT, { api: at(503), local: local(200, waiting, calls) }))
        .toEqual({ kind: "stanje", revision: SENT.revision, state: { kind: "ceka", revision: SENT.revision, requestedAt: REQUESTED_AT } });
      expect(calls).toEqual([["student.submission.get", { params: { assignmentId: ASSIGNMENT } }]]);
    });

    it("is the receipt when it was signed before the state was read", async () => {
      expect(await submitWork(SENT, { api: at(503), local: local(200, { state: "potvrdeno", receipt: RECEIPT }) }))
        .toEqual({ kind: "stanje", revision: SENT.revision, state: { kind: "potvrdeno", receipt: RECEIPT } });
    });

    it.each([
      ["none", 200, { state: "none" }],
      ["another revision", 200, { ...waiting, revision: SENT.revision - 1 }],
      ["a receipt for another revision", 200, { state: "potvrdeno", receipt: { ...RECEIPT, payload: { ...RECEIPT.payload, revision: SENT.revision - 1 } } }],
      ["a receipt for another document", 200, { state: "potvrdeno", receipt: { ...RECEIPT, payload: { ...RECEIPT.payload, documentId: "izmisljeni-rad-0002" } } }],
      ["an answer out of shape", 200, { ...waiting, extra: 1 }],
      ["nothing found", 404, null],
      ["no answer", 503, null],
    ])("stays nepoznato when the state read gives %s", async (_, status, body) => {
      expect(await submitWork(SENT, { api: at(503), local: local(status, body) })).toEqual({ kind: "nepoznato" });
    });

    it("is session-expired when the state read says so", async () => {
      expect(await submitWork(SENT, { api: at(503), local: local(401, null) })).toEqual({ kind: "session-expired" });
    });

    it("sends no read once the session ended", async () => {
      const calls: Parameters<LocalCall>[] = [];
      let live = true;
      const ending: typeof fetch = async (url, init) => { const answer = await reply(503, { status: "unavailable" })(url, init); live = false; return answer; };
      expect(await submitWork(SENT, { current: () => live, api: { baseUrl: BASE, fetchImpl: ending }, local: local(200, waiting, calls) }))
        .toEqual({ kind: "session-expired" });
      expect(calls).toHaveLength(0);
    });

    it.each([408, 500, 502])("a %i reads no state", async (status) => {
      const calls: Parameters<LocalCall>[] = [];
      expect(await submitWork(SENT, { api: at(status), local: local(200, waiting, calls) })).toEqual({ kind: "nepoznato" });
      expect(calls).toHaveLength(0);
    });
  });

  it.each([
    [{ status: "stale_revision" }],
    [{ status: "stale_revision", currentRevision: "9" }],
    [{ status: "not_open", extra: 1 }],
  ])("a 409 %j out of the contract's shape is nepoznato, never a known refusal", async (body) => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(409, body) } })).toEqual({ kind: "nepoznato" });
  });

  it("reads a 409 from its kept body, never from the code alone", () => {
    const result = { ok: false, status: 409, code: "stale_revision" };
    expect(submitOutcomeFrom(result, { status: "stale_revision" }, SENT)).toEqual({ kind: "nepoznato" });
    expect(submitOutcomeFrom(result, undefined, SENT)).toEqual({ kind: "nepoznato" });
    expect(submitOutcomeFrom({ ...result, code: "not_open" }, { status: "not_open" }, SENT)).toEqual({ kind: "greska", code: "not_open" });
  });

  // PIL-K-IZJAVA-VRATA: the server's 409 declaration_required is a warning that sends the student to step 2.
  it("reads 409 declaration_required as izjava, not as an unknown outcome or an error", () => {
    const body = { error: "declaration_required", code: "declaration_required", messageKey: "errors.x", status: 409, requestId: "00000000-0000-4000-8000-000000000000" };
    expect(submitOutcomeFrom({ ok: false, status: 409, code: "declaration_required" }, body, SENT)).toEqual({ kind: "izjava" });
    expect(submitOutcomeFrom({ ok: false, status: 409, code: "unexpected" }, body, SENT)).toEqual({ kind: "izjava" });
    expect(submitOutcomeFrom({ ok: false, status: 409, code: "unexpected" }, { status: "declaration_required" }, SENT)).toEqual({ kind: "izjava" });
    // The same code on another status is no declaration refusal: the work may be submitted.
    expect(submitOutcomeFrom({ ok: false, status: 503, code: "unexpected" }, body, SENT)).toEqual({ kind: "nepoznato" });
  });

  it("checks the receipt against what was sent, though the caller changes its input meanwhile", async () => {
    const input = { ...SENT };
    let answer: (r: Response) => void = () => {};
    const delayed: typeof fetch = () => new Promise((done) => { answer = done; });
    const pending = submitWork(input, { api: { baseUrl: BASE, fetchImpl: delayed } });
    await Promise.resolve();
    input.revision = 8;
    input.documentId = "izmisljeni-rad-0002";
    await new Promise((done) => setTimeout(done, 0));
    answer(new Response(JSON.stringify(submitted(RECEIPT)), { status: 200, headers: { "content-type": "application/json" } }));
    expect(await pending).toEqual({ kind: "predano", receipt: RECEIPT });
  });

  it("does not take a receipt for the revision the input changed to", async () => {
    const input = { ...SENT };
    let answer: (r: Response) => void = () => {};
    const delayed: typeof fetch = () => new Promise((done) => { answer = done; });
    const pending = submitWork(input, { api: { baseUrl: BASE, fetchImpl: delayed } });
    input.revision = 8;
    await new Promise((done) => setTimeout(done, 0));
    const eight = { ...RECEIPT, payload: { ...RECEIPT.payload, revision: 8 } };
    answer(new Response(JSON.stringify(submitted(eight)), { status: 200, headers: { "content-type": "application/json" } }));
    expect(await pending).toEqual({ kind: "nepoznato" });
  });

  it.each(["segment_unsigned", "record_discontinuous", "no_evidence"])("409 blocked %s is odbijeno with its reason", async (reason) => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(409, { status: "blocked", reason }) } }))
      .toEqual({ kind: "odbijeno", reason });
  });

  it.each([[401, { kind: "session-expired" }], [200, { kind: "nepoznato" }], [503, { kind: "nepoznato" }]])(
    "a %i whose body breaks off after the headers is %j", async (status, outcome) => {
      const broken: typeof fetch = async () => new Response(new ReadableStream({
        start(controller) { controller.error(new TypeError("connection reset")); },
      }), { status, headers: { "content-type": "application/json" } });
      expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: broken } })).toEqual(outcome);
    },
  );

  it("is session-expired on a 401 whose JSON body is broken", async () => {
    expect(await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(401, "{not json") } })).toEqual({ kind: "session-expired" });
  });

  it("is session-expired on a 401 session_expired", async () => {
    const outcome = await submitWork(SENT, { api: { baseUrl: BASE, fetchImpl: reply(401, { code: "session_expired" }) } });
    expect(outcome).toEqual({ kind: "session-expired" });
  });
});

describe("AR2.1: another submission of the same revision", () => {
  const first = "0493dfa8-630e-4501-a22c-ae73c24c3211";
  const second = "0493dfa8-630e-4501-a22c-ae73c24c3212";
  const input = { ...SENT, attemptId: second };
  const header = "Ductura-Submission-Attempt";
  const confirmed = { state: "potvrdeno", receipt: RECEIPT };
  const waiting = { state: "ceka", revision: input.revision, requestedAt: REQUESTED_AT };
  const submitted = SUBMIT.find((v) => v.name === "submitted")!;
  function send(echo?: string, sent: Sent[] = []) {
    const headers: Record<string, string> = echo === undefined ? {} : { [header]: echo };
    return fakeOf({ ...submitted, response: { ...submitted.response, headers } }, sent);
  }

  it("adds the key only to the headers and requires the same answer", async () => {
    const requests: Sent[] = [];
    const answer = await submitWork(input, { api: { baseUrl: BASE, fetchImpl: send(second, requests) } });
    expect(answer).toEqual({ kind: "predano", receipt: RECEIPT });
    expect(requests[0]?.headers.get(header)).toBe(second);
    expect(requests[0]?.headers.get("ductus-protocol")).toBe("1");
    expect(JSON.parse(requests[0]!.body)).toEqual({ documentId: input.documentId, revision: input.revision });
  });

  it.each([undefined, first, second.toUpperCase(), second + ", " + second])("rejects a missing, stale or ambiguous echo %s", async (echo) => {
    expect(await submitWork(input, { api: { baseUrl: BASE, fetchImpl: send(echo) } })).toEqual({ kind: "nepoznato" });
    for (const body of [confirmed, waiting]) {
      const read: LocalCall = async () => ({ ok: true, status: 200, body, attemptId: echo ?? null });
      expect(await readSubmissionState(read, ASSIGNMENT, second)).toEqual({ kind: "nepoznato" });
      expect(await submitWork(input, { api: { baseUrl: BASE, fetchImpl: reply(503, {}) }, local: read }))
        .toEqual({ kind: "nepoznato" });
    }
  });

  it("accepts only the current read after a lost response and keeps old none and session answers", async () => {
    const sent: Sent[] = [];
    const lost: typeof fetch = async (url, init) => { await send(second, sent)(url, init); throw new TypeError("lost"); };
    expect(await submitWork(input, { api: { baseUrl: BASE, fetchImpl: lost } })).toEqual({ kind: "nepoznato" });
    expect(sent[0]?.headers.get(header)).toBe(second);
    const calls: Parameters<LocalCall>[] = [];
    const read: LocalCall = async (...call) => {
      calls.push(call);
      return { ok: true, status: 200, body: confirmed, attemptId: second };
    };
    expect(await readSubmissionState(read, ASSIGNMENT, second)).toEqual({ kind: "potvrdeno", receipt: RECEIPT });
    expect(calls).toEqual([["student.submission.get", { params: { assignmentId: ASSIGNMENT }, attemptId: second }]]);
    expect(await readSubmissionState(local(200, { state: "none" }), ASSIGNMENT, second)).toEqual({ kind: "none" });
    expect(await readSubmissionState(local(401, {}), ASSIGNMENT, second)).toEqual({ kind: "session-expired" });
    expect(await readSubmissionState(local(404, {}), ASSIGNMENT, second)).toEqual({ kind: "greska", code: "not_found" });
  });

  it("recovers a recorded submission only through a matching read", async () => {
    const calls: Parameters<LocalCall>[] = [];
    const read: LocalCall = async (...call) => {
      calls.push(call);
      return { ok: true, status: 200, body: waiting, attemptId: second };
    };
    for (const status of [409, 503]) {
      const api = { baseUrl: BASE, fetchImpl: reply(status, { status: "already_requested", revision: input.revision }) };
      expect(await submitWork(input, { api, local: read })).toEqual({
        kind: "stanje", revision: input.revision, state: { kind: "ceka", revision: input.revision, requestedAt: REQUESTED_AT },
      });
    }
    expect(calls.map(([, request]) => request.attemptId)).toEqual([second, second]);
  });

  it("keeps the original id during the 429 wait even if the caller changes its copy", async () => {
    let now = 1;
    const sent: Sent[] = [];
    const mutable = { ...input };
    const fetchImpl: typeof fetch = async (url, init) => {
      if (sent.length) return send(second, sent)(url, init);
      await send(first, sent)(url, init);
      return Response.json({}, { status: 429 });
    };
    const result = await submitWork(mutable, {
      api: { baseUrl: BASE, fetchImpl }, signal: new AbortController().signal, now: () => now,
      sleep: async (ms) => { now += ms; mutable.attemptId = first; },
    });
    expect(result.kind).toBe("predano");
    expect(sent.map((r) => r.headers.get(header))).toEqual([second, second]);
  });

  it.each(["", second.toUpperCase(), first.replace("-4501-", "-1501-"), "invalid"])("never sends malformed key %s", async (attemptId) => {
    const sent: Sent[] = [];
    const calls: Parameters<LocalCall>[] = [];
    expect(await submitWork({ ...input, attemptId }, { api: { baseUrl: BASE, fetchImpl: send(second, sent) } })).toEqual({ kind: "nepoznato" });
    expect(await readSubmissionState(local(200, confirmed, calls), ASSIGNMENT, attemptId)).toEqual({ kind: "nepoznato" });
    expect([sent, calls]).toEqual([[], []]);
  });
});

describe("retryDelayMs (WEB-429-PREDAJA)", () => {
  const NOW = Date.parse("2026-11-30T12:00:00.000Z");
  it.each([
    ["7", 7_000],
    ["120", 120_000],
    ["0", RETRY_FLOOR_MS],
    [" 3 ", 3_000],
    ["Mon, 30 Nov 2026 12:00:42 GMT", 42_000],
    ["Mon, 30 Nov 2026 11:59:00 GMT", RETRY_FLOOR_MS],
  ] as const)("Retry-After %j waits %i ms", (header, ms) => {
    expect(retryDelayMs(header, NOW)).toBe(ms);
  });

  it.each([
    null, "", "soon", "-1", "1.5", "1e3", "0x10", "1234567890",
    "Tue, 30 Nov 2026 12:00:42 GMT", "Tue, 31 Feb 2026 12:00:42 GMT", "Monday, 30-Nov-26 12:00:42 GMT",
    "2026-11-30T12:00:42Z", "Mon, 30 Nov 2026 12:00:42 UTC",
  ])("Retry-After %j is not a value: the default wait", (header) => {
    expect(retryDelayMs(header, NOW)).toBe(RETRY_DEFAULT_MS);
  });
});

describe("submitWork on 429 (WEB-429-PREDAJA, over a fake server)", () => {
  const ok = SUBMIT.find((v) => v.name === "submitted") as FakeVector;
  const requested = SUBMIT.find((v) => v.name === "already-requested") as FakeVector;
  const START = Date.parse("2026-11-30T12:00:00.000Z");
  type Answer = { status: number; body: unknown; type?: string; retryAfter?: string };
  const busy = (retryAfter?: string, body: unknown = { status: "too_many_requests" }, type = "application/json"): Answer =>
    ({ status: 429, body, type, ...(retryAfter === undefined ? {} : { retryAfter }) });
  const fromVector = (v: FakeVector): Answer => ({ status: v.response.status, body: v.response.body, type: v.response.contentType });

  /** A fake server that answers in turn, and a clock that moves only when the client sleeps. */
  function server(answers: readonly Answer[], extra: Partial<SubmitDeps> & { early?: number } = {}) {
    let clock = START;
    const sent: (Sent & { at: number })[] = [];
    const waits: (RetryWait | null)[] = [];
    const slept: number[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      sent.push({ url: String(input), method: init?.method ?? "GET", headers: new Headers(init?.headers), body: String(init?.body ?? ""), at: clock });
      const a = answers[Math.min(sent.length - 1, answers.length - 1)] as Answer;
      const headers: Record<string, string> = { "content-type": a.type ?? "application/json" };
      if (a.retryAfter !== undefined) headers["retry-after"] = a.retryAfter;
      return new Response(typeof a.body === "string" ? a.body : JSON.stringify(a.body), { status: a.status, headers });
    };
    const { early = 0, ...rest } = extra;
    const deps: SubmitDeps = {
      local: WAITING, api: { baseUrl: BASE, fetchImpl }, now: () => clock, onWait: (w) => waits.push(w), signal: new AbortController().signal,
      // `early`: the first timer fires that many ms too soon, as browsers' timers may.
      sleep: async (ms) => { clock += slept.length === 0 ? ms - early : ms; slept.push(ms); },
      ...rest,
    };
    return { sent, waits, slept, deps, at: () => clock };
  }

  it("waits the seconds of Retry-After, then sends the same bytes again and reads the receipt", async () => {
    const s = server([busy("7"), fromVector(ok)]);
    const outcome = await submitWork(SENT, s.deps);
    expect(outcome.kind).toBe("predano");
    expect(s.sent.map((r) => r.at - START)).toEqual([0, 7_000]);
    expect(s.sent[1]?.body).toBe(s.sent[0]?.body);
    expect(JSON.parse(s.sent[1]?.body ?? "")).toEqual({ documentId: SENT.documentId, revision: SENT.revision });
    expect([...(s.sent[1]?.headers ?? [])]).toEqual([...(s.sent[0]?.headers ?? [])]);
    expect(s.waits).toEqual([{ retryAt: START + 7_000, attempt: 2 }, null]);
  });

  it("waits until an HTTP-date", async () => {
    const s = server([busy("Mon, 30 Nov 2026 12:00:30 GMT"), fromVector(ok)]);
    expect((await submitWork(SENT, s.deps)).kind).toBe("predano");
    expect(s.sent.map((r) => r.at - START)).toEqual([0, 30_000]);
  });

  it("waits the default without Retry-After, or with one that is not a value", async () => {
    for (const header of [undefined, "soon", "Tue, 31 Feb 2026 12:00:30 GMT"]) {
      const s = server([busy(header), fromVector(ok)]);
      expect((await submitWork(SENT, s.deps)).kind).toBe("predano");
      expect(s.sent.map((r) => r.at - START)).toEqual([0, RETRY_DEFAULT_MS]);
    }
  });

  it("reads a 429 whose body is not JSON, or is broken JSON, as a wait too", async () => {
    for (const [body, type] of [["<html>busy</html>", "text/html"], ["{not json", "application/json"]] as const) {
      const s = server([busy("2", body, type), fromVector(ok)]);
      expect((await submitWork(SENT, s.deps)).kind).toBe("predano");
      expect(s.sent).toHaveLength(2);
    }
  });

  it("never sends before the wait is over, though the timer fires early", async () => {
    const s = server([busy("10"), fromVector(ok)], { early: 4_000 });
    expect((await submitWork(SENT, s.deps)).kind).toBe("predano");
    expect(s.slept).toEqual([10_000, 4_000]);
    expect(s.sent).toHaveLength(2);
    expect((s.sent[1]?.at ?? 0) - START).toBeGreaterThanOrEqual(10_000);
  });

  it(`sends at most ${RETRY_ATTEMPTS} requests, then is nepoznato, never predano`, async () => {
    const s = server([busy("1")]);
    expect(await submitWork(SENT, s.deps)).toEqual({ kind: "nepoznato" });
    expect(s.sent).toHaveLength(RETRY_ATTEMPTS);
    expect(new Set(s.sent.map((r) => r.body)).size).toBe(1);
    expect(s.waits.filter((w) => w !== null).map((w) => w?.attempt)).toEqual([2, 3, 4, 5]);
    expect(s.waits.at(-1)).toBeNull();
  });

  it("reads the state when a retry finds the first request recorded (409 already_requested)", async () => {
    const s = server([busy("3"), fromVector(requested)]);
    expect(await submitWork(SENT, s.deps)).toMatchObject({ kind: "stanje", revision: 6 });
  });

  it("does not wait for a caller that cannot stop the wait (no signal): nepoznato after one request", async () => {
    const s = server([busy("1"), fromVector(ok)]);
    const { signal: _none, ...unstoppable } = s.deps;
    expect(await submitWork(SENT, unstoppable)).toEqual({ kind: "nepoznato" });
    expect(s.sent).toHaveLength(1);
    expect(s.waits).toEqual([]);
  });

  it("does not wait longer than the maximum: nepoznato after one request", async () => {
    const s = server([busy(String(RETRY_MAX_MS / 1000 + 1)), fromVector(ok)]);
    expect(await submitWork(SENT, s.deps)).toEqual({ kind: "nepoznato" });
    expect(s.sent).toHaveLength(1);
    expect(s.waits).toEqual([]);
  });

  it("stops the wait when the page closes: nothing more is sent", async () => {
    const stop = new AbortController();
    const s = server([busy("60"), fromVector(ok)], { signal: stop.signal });
    s.deps = { ...s.deps, sleep: async () => { stop.abort(); } };
    expect(await submitWork(SENT, s.deps)).toEqual({ kind: "nepoznato" });
    expect(s.sent).toHaveLength(1);
    expect(s.waits.at(-1)).toBeNull();
  });

  it("stops the wait on a sign-out: the session has ended, nothing more is sent", async () => {
    let signedIn = true;
    const s = server([busy("60"), fromVector(ok)], { current: () => signedIn });
    const sleep = s.deps.sleep;
    s.deps = { ...s.deps, sleep: async (ms, signal) => { signedIn = false; await sleep?.(ms, signal); } };
    expect(await submitWork(SENT, s.deps)).toEqual({ kind: "session-expired" });
    expect(s.sent).toHaveLength(1);
  });

  it("asks the server once per wait, before the same request goes again, whether it is still the page's session", async () => {
    let asked = 0;
    const s = server([busy("3"), busy("3"), fromVector(ok)], { sameSession: async () => { asked += 1; return true; } });
    expect((await submitWork(SENT, s.deps)).kind).toBe("predano");
    expect(asked).toBe(2);
    expect(s.sent).toHaveLength(3);
  });

  it("sends nothing more when another session holds the cookie now, or the server cannot say (review #1334)", async () => {
    for (const sameSession of [async () => false, async () => { throw new TypeError("offline"); }]) {
      const s = server([busy("3"), fromVector(ok)], { sameSession });
      expect(await submitWork(SENT, s.deps)).toEqual({ kind: "nepoznato" });
      expect(s.sent).toHaveLength(1);
    }
  });

  it("is session-expired when the session ended here while the server was asked", async () => {
    let signedIn = true;
    const s = server([busy("3"), fromVector(ok)], { current: () => signedIn, sameSession: async () => { signedIn = false; return false; } });
    expect(await submitWork(SENT, s.deps)).toEqual({ kind: "session-expired" });
    expect(s.sent).toHaveLength(1);
  });

  it("waits on the real timer by default, and the abort ends it at once", async () => {
    const stop = new AbortController();
    const s = server([busy("1"), fromVector(ok)], { signal: stop.signal });
    const { sleep: _fake, now: _clock, ...real } = s.deps;
    const pending = submitWork(SENT, real);
    await new Promise((resolve) => setTimeout(resolve, 20));
    stop.abort();
    expect(await pending).toEqual({ kind: "nepoznato" });
    expect(s.sent).toHaveLength(1);
  });
});

describe("readSubmissionState (TODO(ugovor))", () => {
  it.each([
    [{ state: "none" }, { kind: "none" }],
    [{ state: "ceka", revision: 7, requestedAt: "2026-12-20T21:14:05.123456Z" }, { kind: "ceka", revision: 7, requestedAt: "2026-12-20T21:14:05.123456Z" }],
    [{ state: "potvrdeno", receipt: RECEIPT }, { kind: "potvrdeno", receipt: RECEIPT }],
    [{ state: "ceka", revision: 7, requestedAt: "2026-12-20T21:14:05Z" }, { kind: "nepoznato" }],
    [{ state: "ceka", revision: 7, requestedAt: "2026-13-40T25:61:61.123456Z" }, { kind: "nepoznato" }],
    [{ state: "ceka", revision: 0, requestedAt: "2026-12-20T21:14:05.123456Z" }, { kind: "nepoznato" }],
    [{ state: "none", receipt: RECEIPT }, { kind: "nepoznato" }],
    [{ state: "potvrdeno", receipt: { ...RECEIPT, extra: 1 } }, { kind: "nepoznato" }],
    [{ state: "potvrdeno", receipt: { ...RECEIPT, payload: { ...RECEIPT.payload, assignmentId: "00000000-0000-4000-8000-0000000000a2" } } }, { kind: "nepoznato" }],
    [{ state: "submitted" }, { kind: "nepoznato" }],
  ])("200 %j reads as %j", async (body, read) => {
    expect(await readSubmissionState(local(200, body), ASSIGNMENT)).toEqual(read);
  });

  it.each([
    [401, { kind: "session-expired" }],
    [404, { kind: "greska", code: "not_found" }],
    [503, { kind: "nepoznato" }],
    [201, { kind: "nepoznato" }],
  ])("%i reads as %j", async (status, read) => {
    expect(await readSubmissionState(local(status, { state: "none" }), ASSIGNMENT)).toEqual(read);
  });

  it("is nepoznato when the transport throws", async () => {
    expect(await readSubmissionState(async () => { throw new Error("x"); }, ASSIGNMENT)).toEqual({ kind: "nepoznato" });
  });
});

describe("readRequirements (TODO(ugovor))", () => {
  it.each([
    [{ wordRange: null }, { kind: "ready", wordRange: null }],
    [{ wordRange: { min: 1200, max: 1600 } }, { kind: "ready", wordRange: { min: 1200, max: 1600 } }],
    [{ wordRange: { min: 1600, max: 1200 } }, { kind: "nepoznato" }],
    [{ wordRange: { min: 1200 } }, { kind: "nepoznato" }],
    [{ wordRange: null, extra: 1 }, { kind: "nepoznato" }],
    [{}, { kind: "nepoznato" }],
  ])("200 %j reads as %j", async (body, read) => {
    const calls: Parameters<LocalCall>[] = [];
    expect(await readRequirements(local(200, body, calls), ASSIGNMENT)).toEqual(read);
    expect(calls).toEqual([["student.assignment-requirements.get", { params: { assignmentId: ASSIGNMENT } }]]);
  });
});

describe("notes (TODO(ugovor))", () => {
  const note = { id: "izmisljena-napomena-1", text: "Ogledna napomena uz predaju.", createdAt: "2026-12-20T21:00:00.000Z" };

  it("reads the list, and nothing out of shape", async () => {
    expect(await readNotes(local(200, { notes: [note] }), ASSIGNMENT)).toEqual({ kind: "ready", notes: [note] });
    expect(await readNotes(local(200, { notes: [{ ...note, author: "x" }] }), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    // NF-3 PR-6 (G-9): the route's milliseconds, not the receipt's microseconds.
    expect(await readNotes(local(200, { notes: [{ ...note, createdAt: "2026-12-20T21:00:00.000000Z" }] }), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    expect(await readNotes(local(401, null), ASSIGNMENT)).toEqual({ kind: "session-expired" });
  });

  it("reads the submitted version of a source reported after the submission (R-146), and nothing else in its place", async () => {
    const late = { ...note, selfReport: { revision: 3 } };
    expect(await readNotes(local(200, { notes: [note, late] }), ASSIGNMENT)).toEqual({ kind: "ready", notes: [note, late] });
    for (const selfReport of [null, {}, { revision: 0 }, { revision: "3" }, { revision: 3, author: "x" }]) {
      expect(await readNotes(local(200, { notes: [{ ...note, selfReport }] }), ASSIGNMENT)).toEqual({ kind: "nepoznato" });
    }
  });

  it("sends the assignment and the text, and reads the added note", async () => {
    const calls: Parameters<LocalCall>[] = [];
    expect(await addNote(local(201, { note }, calls), ASSIGNMENT, note.text)).toEqual({ kind: "added", note });
    expect(calls).toEqual([["student.submission-notes.post", { params: { assignmentId: ASSIGNMENT }, body: { assignmentId: ASSIGNMENT, text: note.text, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) } }]]);
    expect(await addNote(local(422, null), ASSIGNMENT, note.text)).toEqual({ kind: "greska", code: "invalid" });
  });

  it("keeps the key of a note whose answer was lost, and takes a new one for another text or after a refusal", async () => {
    const calls: Parameters<LocalCall>[] = [];
    const keyOf = async (text: string, status = 503) => {
      await addNote(local(status, null, calls), ASSIGNMENT, text);
      return (calls.at(-1)![1] as { body: { requestKey: string } }).body.requestKey;
    };
    const first = await keyOf("Prva ogledna napomena.");
    expect(await keyOf("Prva ogledna napomena.")).toBe(first);
    const second = await keyOf("Druga ogledna napomena.");
    expect(second).not.toBe(first);
    expect(await keyOf("Druga ogledna napomena.", 422)).toBe(second);
    expect(await keyOf("Druga ogledna napomena.")).not.toBe(second);
  });

  it("a note refused after a lost answer stays unknown: the first attempt may have written it", async () => {
    const calls: Parameters<LocalCall>[] = [];
    const lost = await addNote(local(503, null, calls), ASSIGNMENT, "Treća ogledna napomena.");
    expect(await addNote(local(422, null, calls), ASSIGNMENT, "Treća ogledna napomena.")).toEqual(lost);
    expect(await addNote(local(422, null, calls), ASSIGNMENT, "Četvrta ogledna napomena.")).not.toEqual(lost);
  });

  it.each([["empty", ""], ["blank", " \n\t "], ["601 characters", "a".repeat(NOTE_MAX + 1)]])(
    "does not send %s text", async (_, text) => {
      const calls: Parameters<LocalCall>[] = [];
      expect(await addNote(local(201, { note }, calls), ASSIGNMENT, text)).toEqual({ kind: "greska", code: "invalid" });
      expect(calls).toHaveLength(0);
    },
  );

  it("counts characters, not UTF-16 units: 600 emoji go", async () => {
    const text = "🌱".repeat(NOTE_MAX);
    expect(await addNote(local(201, { note: { ...note, text } }), ASSIGNMENT, text)).toEqual({ kind: "added", note: { ...note, text } });
  });
});
