// Every vector of the contract, through the generated client, against the fake
// server from @ductura/test-fakes (DAN-752). The transport adds what a browser
// or a hostile caller adds and the generated client cannot (cookie, Origin,
// Sec-Fetch-Site, ductus-protocol, a raw body) and names the vector, so each
// vector gets exactly its own answer. A vector with its own Content-Length
// (a framing fault: invalid, mismatched, slow or broken body) cannot be sent
// by fetch, which owns that header; it goes to the same fake server in process
// (answerFake) with the exact header and bytes.
import type { AddressInfo } from "node:net";
import { createClient, validateInput, type OperationId } from "@ductura/contracts";
import { answerFake, createFakeServer, FAKE_VECTOR_HEADER, ROUTE_TABLE, VECTORS, type FakeVector } from "@ductura/test-fakes/fake-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { acceptedByExtract, AHEAD_OF_PACKAGE, createApi, packageInput, RESPONSES, type Input } from "./api";
import migrationVectors from "./migration-contract-vectors.generated.json" with { type: "json" };

const server = createFakeServer();
let baseUrl = "";

beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((done) => server.close(() => done())));

function transport(vector: FakeVector, sent: { count: number }): typeof fetch {
  return async (input, init) => {
    sent.count += 1;
    const headers = new Headers(init?.headers);
    for (const [name, value] of Object.entries(vector.request.headers ?? {})) {
      if (name !== "content-length") headers.set(name, value);
    }
    headers.set(FAKE_VECTOR_HEADER, vector.name);
    let body = vector.request.rawBody ?? init?.body;
    if (body instanceof FormData) {
      // The generated client hands fetch a FormData; fetch writes its boundary, so here it is written the same way.
      const written = new Response(body);
      headers.set("content-type", written.headers.get("content-type") ?? "");
      body = new Uint8Array(await written.arrayBuffer());
    }
    const length = vector.request.headers?.["content-length"];
    if (length === undefined) return fetch(input, { ...init, headers, body: body as BodyInit | null | undefined });
    const fake: Record<string, string> = Object.fromEntries(headers);
    fake["content-length"] = length;
    const answer = answerFake({
      method: init?.method ?? "GET",
      url: String(input),
      headers: fake,
      body: body instanceof Uint8Array ? body : new TextEncoder().encode(typeof body === "string" ? body : ""),
    });
    return new Response(answer.body === "" ? null : (answer.body as BodyInit), {
      status: answer.status,
      headers: Object.entries(answer.headers).flatMap(([n, v]) => (Array.isArray(v) ? v : [v]).map((x) => [n, x] as [string, string])),
    });
  };
}

function inputOf(vector: FakeVector): Input<OperationId> {
  const { params, query, body } = vector.request;
  return { params, query, body } as Input<OperationId>;
}

function sentCode(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const fields = body as { code?: unknown; error?: unknown; status?: unknown };
  return [fields.code, fields.error, fields.status].find((v): v is string => typeof v === "string");
}

/** Statuses of 400 and above that the contract reads as an answer, not an error (2.0.0). */
const ANSWERS: readonly string[] = ["collaboration.revision-requests.post 409", "live.document.put 409"];

function isAnswer(vector: FakeVector): boolean {
  const { status, body } = vector.response;
  if (status < 400) return true;
  return ANSWERS.includes(`${vector.route} ${status}`) && typeof body === "object" && body !== null
    && !Array.isArray(body) && !("error" in body) && !("code" in body);
}

function expectAnswer(vector: FakeVector, result: { ok: boolean; status: number; code?: string; body?: unknown }): void {
  const { status, body, contentType } = vector.response;
  expect(result.status).toBe(status);
  if (isAnswer(vector)) {
    expect(result.ok).toBe(true);
    if (result.body instanceof Blob) {
      // contracts 3.0.0 reads a declared non-JSON answer as a Blob of the declared type.
      expect(result.body.type).toBe(contentType);
      return;
    }
    expect(result.body).toEqual(contentType?.startsWith("application/json") ? body : undefined);
    return;
  }
  expect(result.ok).toBe(false);
  // Every contracted error is understood: never "unexpected" for a vector.
  expect(result.code).not.toBe("unexpected");
  const named = sentCode(body);
  if (named !== undefined) expect(result.code).toBe(named);
}

// Operations of the contract @ductura/test-fakes has no vectors for. teacher.work-teams-second.post (ARH-S9b) is written ahead of the
// server's extract; its vectors come with that extract, and the check below then asks for this line to go.
const NO_VECTORS_YET: readonly string[] = ["teacher.work-teams-second.post"];

// test-fakes 5.0.0 is ahead of contracts 3.0.0 on this operation: it has routes and vectors, the package has neither.
// Since the extract of 3e70cb35 the server's extract has its route, so src/client/api sends it by that route alone.
const NOT_IN_PACKAGE: readonly string[] = ["teacher.course-assignments-copy.post"];
// The generated client of contracts 3.0.0 cannot send these vectors: it writes `null` for an absent JSON body, and fetch
// writes its own multipart boundary where the vector names a fixed one. Instead of the generated client, their answers
// are read on the wire (`readOnWire`), which sends the vector's own bytes to the same fake server.
// NO_BODY_PROBES: vectors that probe a route with no body at all, for which the generated client writes `null`.
const NO_BODY_PROBES: readonly string[] = ["work.attachments.post unauthorized"];
const unsendableByPackage = (vector: FakeVector) => {
  const type = (ROUTE_TABLE as Record<string, { body: string | null }>)[vector.route]?.body ?? null;
  return type === "multipart/form-data"
    || (type !== null && vector.request.body === undefined && (vector.request.headers?.["content-length"] !== undefined || NO_BODY_PROBES.includes(`${vector.route} ${vector.name}`)));
};

/** The bytes a vector's request body is on the wire: raw as given, multipart with the vector's own boundary, else JSON. */
function wireBody(vector: FakeVector): string | Uint8Array | undefined {
  const { rawBody, body, headers } = vector.request;
  if (rawBody !== undefined) return rawBody;
  if (body === undefined) return undefined;
  const type = (ROUTE_TABLE as Record<string, { body: string | null }>)[vector.route]?.body;
  if (type !== "multipart/form-data") return JSON.stringify(body);
  const boundary = /boundary=(.+)$/.exec(headers?.["content-type"] ?? "")?.[1] ?? "";
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(body as Record<string, string>)) {
    const file = name === "image";
    const head = `--${boundary}\r\nContent-Disposition: form-data; name="${name}"${file ? '; filename="proof.jpg"' : ""}\r\n\r\n`;
    parts.push(Buffer.from(head), file ? Buffer.from(value, "base64") : Buffer.from(value, "utf8"), Buffer.from("\r\n"));
  }
  return new Uint8Array(Buffer.concat([...parts, Buffer.from(`--${boundary}--`)]));
}

/** The answer of the fake server to the vector's own request, sent without any client (status and JSON body as the vector says). */
async function readOnWire(vector: FakeVector): Promise<void> {
  const route = (ROUTE_TABLE as Record<string, { method: string; path: string }>)[vector.route]!;
  const params = (vector.request.params ?? {}) as Record<string, string>;
  const query = new URLSearchParams((vector.request.query ?? {}) as Record<string, string>).toString();
  const path = route.path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(params[name] ?? ""));
  const sent = { count: 0 };
  const res = await transport(vector, sent)(`${baseUrl}${path}${query === "" ? "" : `?${query}`}`, { method: route.method, body: wireBody(vector) as BodyInit | undefined });
  expect(sent.count).toBe(1);
  expect(res.status).toBe(vector.response.status);
  if (vector.response.contentType?.startsWith("application/json")) expect(await res.json()).toEqual(vector.response.body);
}

/**
 * Whether src/client/api sends the vector: (the package takes it and the route is in the package) or (the route is ahead of
 * the package, or outside it, and the extract's route takes it). student.source-proofs.post never goes by api.
 */
function sendableByApi(vector: FakeVector): boolean {
  const id = vector.route as OperationId;
  const input = inputOf(vector);
  const validByPackage = (["params", "query", "body"] as const).every((part) => validateInput(id, part, packageInput(part, input[part])));
  const byPackage = validByPackage && !NOT_IN_PACKAGE.includes(vector.route) && vector.route !== "student.source-proofs.post";
  const byExtract = (AHEAD_OF_PACKAGE.has(vector.route) || NOT_IN_PACKAGE.includes(vector.route)) && acceptedByExtract(vector.route, input);
  return byPackage || byExtract;
}

describe("contract vectors through the generated client", () => {
  it("has vectors for every operation of the contract and nothing else", () => {
    const routes = new Set(VECTORS.map((v) => v.route));
    const tableRoutes = Object.keys(ROUTE_TABLE);
    expect([...routes].sort()).toEqual([...tableRoutes].sort());
    // A route outside the package is known to api only through the extract.
    for (const r of NOT_IN_PACKAGE) expect(RESPONSES.has(r)).toBe(migrationVectors.some((vector) => vector.route === r));
    // The contract may be ahead of test-fakes only by the named operations.
    const allRoutes = new Set([...tableRoutes.filter((r) => !NOT_IN_PACKAGE.includes(r)), ...NO_VECTORS_YET, ...migrationVectors.map((vector) => vector.route)]);
    expect([...RESPONSES.keys()].sort()).toEqual([...allRoutes].sort());
    for (const r of NO_VECTORS_YET) expect(routes.has(r)).toBe(false);
  });

  it("has an answer vector for every contracted answer of 400 and above", () => {
    // Both ways: expectAnswer below fails when the generated client reads any
    // other vector of 400 and above as ok, or one of these as an error.
    const answered = VECTORS.filter((v) => v.response.status >= 400 && isAnswer(v));
    expect([...new Set(answered.map((v) => `${v.route} ${v.response.status}`))].sort()).toEqual([...ANSWERS]);
  });

  it("sends a vector the package refuses only on a route ahead of the package, and a route outside it only by the extract", () => {
    const refused = VECTORS.filter((v) => !(["params", "query", "body"] as const).every((part) => validateInput(v.route as OperationId, part, packageInput(part, inputOf(v)[part]))));
    // contracts 3.0.0 has caught up on every vector, so this may be empty; it guards the branch for the next package.
    for (const v of refused.filter(sendableByApi)) expect(AHEAD_OF_PACKAGE.has(v.route) || NOT_IN_PACKAGE.includes(v.route)).toBe(true);
    for (const v of VECTORS.filter((x) => x.route === "student.source-proofs.post")) expect(sendableByApi(v)).toBe(false);
    for (const v of VECTORS.filter((x) => NOT_IN_PACKAGE.includes(x.route))) expect(sendableByApi(v)).toBe(acceptedByExtract(v.route, inputOf(v)));
  });

  for (const vector of VECTORS) {
    const id = vector.route as OperationId;
    const input = inputOf(vector);
    // The package is behind the server on a few operations (AHEAD_OF_PACKAGE): api sends what the extract accepts.
    // The vector's own `rawBody` (or framing header) is put on the wire by `transport`, so api is judged on its input alone.
    const sendable = sendableByApi(vector);

    if (NOT_IN_PACKAGE.includes(vector.route) || unsendableByPackage(vector)) {
      it(`${vector.route} ${vector.name}: the answer on the wire (the generated client cannot send it)`, () => readOnWire(vector));
    } else {
      it(`${vector.route} ${vector.name}: the generated client reads the answer`, async () => {
        const sent = { count: 0 };
        const result = await createClient(baseUrl, transport(vector, sent))(id, input);
        expect(sent.count).toBe(1);
        expectAnswer(vector, result as never);
      });
    }

    it(`${vector.route} ${vector.name}: src/client/api ${sendable ? "accepts the answer" : "refuses before sending"}`, async () => {
      const sent = { count: 0 };
      const result = await createApi({ baseUrl, fetchImpl: transport(vector, sent) })(id, input);
      if (!sendable) {
        expect(result).toEqual({ ok: false, status: 0, code: "client_rejected" });
        expect(sent.count).toBe(0);
        return;
      }
      expect(sent.count).toBe(1);
      expectAnswer(vector, result as never);
    });
  }
});
