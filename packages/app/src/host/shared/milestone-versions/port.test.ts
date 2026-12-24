// PROC-KT-WEB: the port over a stand-in client and over the real client with a stand-in fetch. Invented works only.
import { describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { compareVersions, confirmVersion, formatOf, readVersions, shareVersion, uploadVersion, versionsOf, type Call, type StageVersion } from "./port";

const W = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M1 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const M2 = "8b3f5e74-ae3c-4d90-9f4b-2c3d4e5f6071";
const V1 = "9c4a6f85-bf4d-4ea1-8a5c-3d4e5f607182";
const V2 = "ad5b7096-c05e-4fb2-9b6d-4e5f60718293";
const SHA = "a".repeat(64);
const version = (versionId: string, milestoneId: string, sharedMinute: string | null = null): StageVersion => ({
  versionId, milestoneId, source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 1200,
  confirmedMinute: "2026-12-08T09:30:00.000Z", sharedMinute,
}) as StageVersion;
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const bad = (status: number, code = "x") => ({ ok: false, status, code });
const stub = (answer: unknown) => vi.fn(async () => answer) as unknown as Call & ReturnType<typeof vi.fn>;
const docx = (text = "x", name = "izmisljeno.docx") => new File([text], name);
const uploaded = (nodes: unknown[], over: Record<string, unknown> = {}) => ok({
  versionId: V1, milestoneId: M1, fileFormat: "docx", contentSha256: SHA, content: { nodes }, ...over,
}, 201);

describe("milestone versions port (PROC-KT-WEB)", () => {
  it("knows only .docx and .odt, by extension", () => {
    expect([formatOf({ name: "a.DOCX" }), formatOf({ name: "b.odt" }), formatOf({ name: "c.pdf" }), formatOf({ name: "docx" })]).toEqual(["docx", "odt", null, null]);
  });

  it("reads the list; 401 is signedOut, any other failure or a throw is unavailable", async () => {
    const list = [version(V1, M1), version(V2, M2)];
    expect(await readVersions(stub(ok({ versions: list })), W)).toEqual({ kind: "ready", versions: list });
    expect(await readVersions(stub(bad(401)), W)).toEqual({ kind: "signedOut" });
    expect(await readVersions(stub(bad(404)), W)).toEqual({ kind: "unavailable" });
    expect(await readVersions(vi.fn(async () => { throw new Error("offline"); }) as unknown as Call, W)).toEqual({ kind: "unavailable" });
    expect(versionsOf(list, M2.toUpperCase())).toEqual([list[1]]);
  });

  it("checks the file before sending anything", async () => {
    const call = stub(uploaded([]));
    expect(await uploadVersion(call, W, M1, docx("x", "rad.pdf"))).toEqual({ kind: "type" });
    expect(await uploadVersion(call, W, M1, docx(""))).toEqual({ kind: "empty" });
    expect(await uploadVersion(call, W, M1, new File([new Uint8Array(2 * 1024 * 1024 + 1)], "velik.docx"))).toEqual({ kind: "tooLarge" });
    expect(call).not.toHaveBeenCalled();
  });

  it("turns the server's preview into plain text blocks, headings marked", async () => {
    const call = stub(uploaded([
      { type: "heading", level: 1, children: [{ text: "Uvod" }] },
      { type: "paragraph", children: [{ text: "Prvi " }, { text: "odlomak." }] },
      { type: "paragraph", children: [{ text: "  " }] },
    ]));
    expect(await uploadVersion(call, W, M1, docx())).toEqual({ kind: "preview", preview: {
      versionId: V1, milestoneId: M1, contentSha256: SHA, fileFormat: "docx",
      blocks: [{ heading: true, text: "Uvod" }, { heading: false, text: "Prvi odlomak." }],
    } });
  });

  it("maps the upload errors and refuses an answer for another stage or format", async () => {
    const at = async (answer: unknown) => (await uploadVersion(stub(answer), W, M1, docx())).kind;
    expect(await at(bad(401))).toBe("signedOut");
    expect(await at(bad(403, "import_not_allowed"))).toBe("notAllowed");
    expect(await at(bad(413, "body_too_large"))).toBe("tooLarge");
    expect(await at(bad(422, "invalid_document"))).toBe("unreadable");
    expect(await at(bad(415, "unsupported_media_type"))).toBe("type");
    expect(await at(bad(500))).toBe("unknown");
    expect(await at(bad(404, "not_found"))).toBe("unavailable");
    expect(await at(uploaded([{ type: "paragraph", children: [{ text: "a" }] }], { milestoneId: M2 }))).toBe("unknown");
    expect(await at(uploaded([{ type: "paragraph", children: [{ text: "a" }] }], { fileFormat: "odt" }))).toBe("type");
    expect(await at(uploaded([{ type: "paragraph", children: [{ text: " " }] }]))).toBe("empty");
  });

  it("keeps the key for the same file after a lost answer, and takes a new one for other bytes or after a refusal", async () => {
    const lost = vi.fn(async () => { throw new Error("offline"); }) as unknown as Call & ReturnType<typeof vi.fn>;
    const refused = stub(bad(422, "invalid_document"));
    const keyOf = async (text: string, by = lost) => {
      const { kind } = await uploadVersion(by, W, M1, docx(text));
      return { kind, key: (by.mock.calls.at(-1)![1] as { body: { requestKey: string } }).body.requestKey };
    };
    const first = await keyOf("a");
    expect(first.kind).toBe("unknown");
    expect((await keyOf("a")).key).toBe(first.key);
    const other = await keyOf("b");
    expect(other.key).not.toBe(first.key);
    expect(await keyOf("b", refused)).toEqual({ kind: "unreadable", key: other.key });
    expect((await keyOf("b")).key).not.toBe(other.key);
  });

  it("confirms with the preview's hash; an expired or changed preview asks for the file again", async () => {
    const preview = { versionId: V1, milestoneId: M1, contentSha256: SHA, fileFormat: "docx" as const, blocks: [] };
    const call = stub(ok({ versionId: V1, confirmedMinute: "2026-12-08T09:30:00.000Z" }));
    expect(await confirmVersion(call, W, preview)).toEqual({ kind: "done" });
    expect(call.mock.calls[0]).toEqual(["work.milestone-versions.confirm.post", {
      params: { documentId: W, milestoneId: M1, versionId: V1 }, query: undefined, body: { contentSha256: SHA },
    }]);
    for (const code of ["import_expired", "import_not_found", "import_manifest_mismatch"]) {
      expect(await confirmVersion(stub(bad(409, code)), W, preview)).toEqual({ kind: "expired" });
    }
    expect(await confirmVersion(stub(bad(403, "import_not_allowed")), W, preview)).toEqual({ kind: "notAllowed" });
    expect(await confirmVersion(stub(ok({ versionId: V2, confirmedMinute: "x" })), W, preview)).toEqual({ kind: "unavailable" });
  });

  it("shares one version; another version in the answer is unavailable", async () => {
    const call = stub(ok({ versionId: V1, sharedMinute: "2026-12-08T10:00:00.000Z" }));
    expect(await shareVersion(call, W, version(V1, M1))).toEqual({ kind: "done" });
    expect(call.mock.calls[0]![1]).toEqual({ params: { documentId: W, milestoneId: M1, versionId: V1 }, query: undefined, body: {} });
    expect(await shareVersion(stub(bad(401)), W, version(V1, M1))).toEqual({ kind: "signedOut" });
    expect(await shareVersion(stub(ok({ versionId: V2, sharedMinute: "x" })), W, version(V1, M1))).toEqual({ kind: "unavailable" });
  });

  it("compares two different versions only; 503 and a mismatched echo are unavailable", async () => {
    const body = { from: V1, to: V2, blocks: [{ kind: "paragraph", change: "unchanged", text: "a" }] };
    const call = stub(ok(body));
    expect(await compareVersions(call, W, V1, V1)).toEqual({ kind: "unavailable" });
    expect(call).not.toHaveBeenCalled();
    expect(await compareVersions(call, W, V1, V2)).toEqual({ kind: "ready", comparison: body });
    expect(call.mock.calls[0]![1]).toEqual({ params: { documentId: W }, query: { from: V1, to: V2 }, body: undefined });
    expect(await compareVersions(stub(bad(503)), W, V1, V2)).toEqual({ kind: "unavailable" });
    expect(await compareVersions(stub(ok({ ...body, to: V1 })), W, V1, V2)).toEqual({ kind: "unavailable" });
  });

  it("over the real client: the upload sends only the file's content, never its name", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ code: "import_not_allowed" }, { status: 403 }));
    const call = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl });
    expect(await uploadVersion(call, W, M1, docx("sadrzaj", "tajno-ime.docx"))).toEqual({ kind: "notAllowed" });
    const [url, init] = fetchImpl.mock.calls[0]!;
    const path = new URL(String(url)).pathname;
    expect(path.startsWith("/api/v1/") && path.includes(W) && path.includes(M1)).toBe(true);
    expect(init?.method).toBe("POST");
    expect(String(init?.body)).not.toContain("tajno-ime");
    expect(Object.keys(JSON.parse(String(init?.body)))).toEqual(["fileBase64", "requestKey"]);
  });
});
