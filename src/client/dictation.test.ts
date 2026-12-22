import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import { createDictationPort, DICTATION_MAX_SAMPLES, DICTATION_MIN_SAMPLES, wavOf } from "./dictation";

const WORK = "izmisljeni-rad-0001";
type Vector = { route: string; name: string; request: { body?: { audioBase64?: string } }; response: { status: number; headers?: Record<string, string>; body?: unknown } };
const vectors = (JSON.parse(readFileSync(new URL("./migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[])
  .filter((v) => v.route === "work.dictation.post");
const vector = (name: string) => {
  const found = vectors.find((v) => v.name === name);
  if (!found) throw new Error(`no vector ${name}`);
  return found;
};

function answering(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } }));
  return { fetchImpl, port: createDictationPort(WORK, { baseUrl: "https://ductura.example.invalid", fetchImpl }) };
}
const from = (name: string) => { const { status, body, headers } = vector(name).response; return answering(status, body, headers); };
const signal = new AbortController().signal;
const second = new Int16Array(16_000).fill(1200);
const sentBody = (fetchImpl: ReturnType<typeof answering>["fetchImpl"]) => JSON.parse(String(fetchImpl.mock.calls[0]![1]!.body)) as { audioBase64: string };

describe("the sound as the contract takes it", () => {
  it("is byte for byte the contract's own WAV for the same samples", () => {
    const contract = Buffer.from(vector("recognised").request.body!.audioBase64!, "base64");
    const data = contract.subarray(44);
    const samples = new Int16Array(data.length / 2).map((_, i) => data.readInt16LE(i * 2));
    expect(Buffer.from(wavOf(samples)).equals(contract)).toBe(true);
  });

  it("goes to the work's own route as canonical Base64, with the caller's signal", async () => {
    const { fetchImpl, port } = from("recognised");
    expect(await port.hear(second, signal)).toEqual({ kind: "text", text: "Prvi odlomak govori o gradu." });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toBe(`/api/v1/works/${WORK}/dictation`);
    expect(init).toMatchObject({ method: "POST", signal });
    expect(Buffer.from(sentBody(fetchImpl).audioBase64, "base64").equals(Buffer.from(wavOf(second)))).toBe(true);
  });

  it("takes the longest piece of the contract and sends nothing shorter or longer than its bounds", async () => {
    const { fetchImpl, port } = from("recognised");
    expect(await port.hear(new Int16Array(DICTATION_MIN_SAMPLES - 1), signal)).toEqual({ kind: "failed" });
    expect(await port.hear(new Int16Array(DICTATION_MAX_SAMPLES + 1), signal)).toEqual({ kind: "failed" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await port.hear(new Int16Array(DICTATION_MAX_SAMPLES), signal)).kind).toBe("text");
    expect((await port.hear(new Int16Array(DICTATION_MIN_SAMPLES), signal)).kind).toBe("text");
  });
});

describe("what the answer means", () => {
  it("reads silence as an empty text, and an answer off the contract as a failure", async () => {
    expect(await from("nothing-heard").port.hear(second, signal)).toEqual({ kind: "text", text: "" });
    expect(await answering(200, { text: "a", confidence: 1 }).port.hear(second, signal)).toEqual({ kind: "failed" });
  });

  it("tells off, busy and refused apart", async () => {
    expect(await from("unavailable").port.hear(second, signal)).toEqual({ kind: "unavailable" });
    expect(await answering(503, vector("unavailable").response.body, { "retry-after": "2" }).port.hear(second, signal)).toEqual({ kind: "busy", seconds: 2 });
    expect(await from("too-many-attempts").port.hear(second, signal)).toEqual({ kind: "busy", seconds: 12 });
    for (const name of ["unauthorized", "not-found", "not-accepting"]) expect(await from(name).port.hear(second, signal), name).toEqual({ kind: "refused" });
    for (const name of ["invalid-input", "cross-site", "body-too-large"]) expect(await from(name).port.hear(second, signal), name).toEqual({ kind: "failed" });
  });

  it("does not throw when the network is gone", async () => {
    const port = createDictationPort(WORK, { baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new TypeError("offline"); } });
    expect(await port.hear(second, signal)).toEqual({ kind: "failed" });
    expect(await port.offered()).toBe("unknown");
  });
});

describe("whether dictation is offered", () => {
  it("asks with a body of the contract's shape that is no sound, so nothing is recognised", async () => {
    const { fetchImpl, port } = from("invalid-input");
    expect(await port.offered()).toBe("yes");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const bytes = Buffer.from(sentBody(fetchImpl).audioBase64, "base64");
    expect(bytes.toString("base64")).toBe(sentBody(fetchImpl).audioBase64);
    expect(bytes.every((byte) => byte === 0)).toBe(true);
  });

  it("is no when the route says unavailable, or when the person may not write in the work", async () => {
    for (const name of ["unavailable", "not-found", "not-accepting", "unauthorized", "cross-site"]) expect(await from(name).port.offered(), name).toBe("no");
    expect(await from("too-many-attempts").port.offered()).toBe("yes");
  });
});
