// WEB-PRILOZI-ISTR: the ports over the real shared client (createApi) with a fake transport: the routes of the
// extract, the bodies sent, and every answer that is not the contract's read as "unavailable" or a refusal.
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api.ts";

import { saveFile } from "./download";
import { ASSIGNMENT, ATTACHMENT, OTHER, STUDENT, attachment, listing, wire, wireListing } from "./fixtures";
import { attachmentsPort, mentorPort } from "./port";

type Sent = { url: string; method: string; body: unknown };

function transport(status: number, body: unknown, sent: Sent[] = []): typeof fetch {
  return async (input, init) => {
    const text = typeof init?.body === "string" ? init.body : undefined;
    sent.push({ url: String(input), method: init?.method ?? "GET", body: text === undefined ? undefined : JSON.parse(text) });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
}

const api = (status: number, body: unknown, sent?: Sent[]) => createApi({ baseUrl: "http://ductura.test", fetchImpl: transport(status, body, sent) });
const description = attachment().description;

describe("student port", () => {
  it("reads the list from the student route of the work", async () => {
    const sent: Sent[] = [];
    const l = listing();
    const read = await attachmentsPort(api(200, wireListing(l), sent)).list(ASSIGNMENT);
    expect(read).toEqual({ kind: "ready", listing: l });
    expect(sent[0]).toMatchObject({ method: "GET", url: `http://ductura.test/api/v1/student/assignments/${ASSIGNMENT}/research-attachments` });
  });
  it("reads 401, 404 and anything else apart, never as an empty list", async () => {
    expect(await attachmentsPort(api(401, { error: "unauthorized" })).list(ASSIGNMENT)).toEqual({ kind: "signedOut" });
    expect(await attachmentsPort(api(404, { error: "not_found" })).list(ASSIGNMENT)).toEqual({ kind: "notFound" });
    expect(await attachmentsPort(api(503, { error: "unavailable" })).list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
    expect(await attachmentsPort(api(200, { attachments: [] })).list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
    const throws = attachmentsPort(createApi({ baseUrl: "http://ductura.test", fetchImpl: async () => { throw new TypeError("offline"); } }));
    expect(await throws.list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
  });
  it("uploads the file with its description at the top level of the body", async () => {
    const sent: Sent[] = [];
    const port = attachmentsPort(api(200, { attachment: wire(attachment()), created: true }, sent));
    const out = await port.add(ASSIGNMENT, { kind: "dataset", fileName: "izmisljeni-skup.csv", contentBase64: "YSxi" }, description);
    expect(out).toEqual({ kind: "ok", attachment: attachment(), created: true });
    expect(sent[0]?.method).toBe("POST");
    expect(sent[0]?.url).toBe(`http://ductura.test/api/v1/student/assignments/${ASSIGNMENT}/research-attachments`);
    expect(sent[0]?.body).toEqual({ kind: "dataset", fileName: "izmisljeni-skup.csv", contentBase64: "YSxi", ...description });
  });
  it("says when the same bytes returned the existing attachment", async () => {
    const out = await attachmentsPort(api(200, { attachment: wire(attachment()), created: false })).add(ASSIGNMENT,
      { kind: "code", fileName: "a.py", contentBase64: "YSxi" }, description);
    expect(out).toMatchObject({ kind: "ok", created: false });
  });
  it("maps the write refusals of the contract", async () => {
    const port = (status: number, error: string) => attachmentsPort(api(status, { error }));
    const file = { kind: "dataset", fileName: "a.csv", contentBase64: "YSxi" } as const;
    expect(await port(409, "already_submitted").add(ASSIGNMENT, file, description)).toEqual({ kind: "refused", reason: "alreadySubmitted" });
    expect(await port(422, "invalid_input").add(ASSIGNMENT, file, description)).toEqual({ kind: "refused", reason: "invalid" });
    expect(await port(413, "body_too_large").add(ASSIGNMENT, file, description)).toEqual({ kind: "refused", reason: "tooLarge" });
    expect(await port(401, "unauthorized").add(ASSIGNMENT, file, description)).toEqual({ kind: "refused", reason: "signedOut" });
    expect(await port(404, "not_found").add(OTHER, file, description)).toEqual({ kind: "refused", reason: "notFound" });
    expect(await port(409, "conflict").describe(ATTACHMENT, 1, description)).toEqual({ kind: "refused", reason: "conflict" });
    expect(await port(409, "already_submitted").describe(ATTACHMENT, 1, description)).toEqual({ kind: "refused", reason: "alreadySubmitted" });
  });
  it("refuses before sending a body the contract does not allow", async () => {
    const sent: Sent[] = [];
    const out = await attachmentsPort(api(200, {}, sent)).add(ASSIGNMENT, { kind: "dataset", fileName: "a.csv", contentBase64: "not base64!" }, description);
    expect(out).toEqual({ kind: "refused", reason: "invalid" });
    expect(sent).toEqual([]);
  });
  it("sends a new description with the version it changes", async () => {
    const sent: Sent[] = [];
    const next = attachment({ version: 2 });
    const out = await attachmentsPort(api(200, { attachment: wire(next) }, sent)).describe(ATTACHMENT, 1, description);
    expect(out).toEqual({ kind: "ok", attachment: next, created: false });
    expect(sent[0]).toMatchObject({ method: "PUT", url: `http://ductura.test/api/v1/student/research-attachments/${ATTACHMENT}` });
    expect(sent[0]?.body).toEqual({ expectedVersion: 1, ...description });
  });
});

describe("mentor port and the file", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("saves nothing where the browser cannot compute the digest", async () => {
    const read = await mentorPort(api(200, { attachment: wire(attachment()), contentBase64: "YSxj" })).file(ATTACHMENT);
    vi.stubGlobal("crypto", {});
    const save = vi.fn();
    expect(await saveFile(read, save)).toBe("failed");
    expect(save).not.toHaveBeenCalled();
  });
  it("reads the teacher route for the student of the work", async () => {
    const sent: Sent[] = [];
    const l = listing({ state: "confirmed", submittedAt: "2026-12-02T09:00:00Z", manifestSha256: "b".repeat(64), attachments: [attachment()] });
    expect(await mentorPort(api(200, wireListing(l), sent)).list(ASSIGNMENT, STUDENT)).toEqual({ kind: "ready", listing: l });
    expect(sent[0]?.url).toBe(`http://ductura.test/api/v1/teacher/assignments/${ASSIGNMENT}/students/${STUDENT}/research-attachments`);
  });
  it("a student of another work is 404, shown as not found", async () => {
    expect(await mentorPort(api(404, { error: "not_found" })).list(ASSIGNMENT, OTHER)).toEqual({ kind: "notFound" });
  });
  it("saves the verified bytes and refuses bytes that do not match the digest", async () => {
    const saved: { name: string; size: number }[] = [];
    const save = (blob: Blob, name: string) => { saved.push({ name, size: blob.size }); };
    const good = await mentorPort(api(200, { attachment: wire(attachment()), contentBase64: "YSxi" })).file(ATTACHMENT);
    expect(await saveFile(good, save)).toBe("saved");
    expect(saved).toEqual([{ name: "izmisljeni-skup.csv", size: 3 }]);
    const bad = await mentorPort(api(200, { attachment: wire(attachment()), contentBase64: "YSxj" })).file(ATTACHMENT);
    expect(await saveFile(bad, save)).toBe("mismatch");
    expect(saved).toHaveLength(1);
    expect(await saveFile(await mentorPort(api(404, { error: "not_found" })).file(OTHER), save)).toBe("failed");
    expect(await saveFile(await mentorPort(api(401, { error: "unauthorized" })).file(ATTACHMENT), save)).toBe("signedOut");
  });
});
