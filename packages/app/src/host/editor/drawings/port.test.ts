import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api.ts";

import { saveOriginal, previewImage } from "./download";
import { ASSIGNMENT, DRAWING, STUDENT, V2, drawing, version } from "./fixtures";
import { drawingsPort, mentorPort } from "./port";

type Sent = { url: string; method: string; body: unknown };
const api = (status: number, body: unknown, sent: Sent[] = []) => createApi({
  baseUrl: "http://ductura.test",
  fetchImpl: async (input, init) => {
    const text = typeof init?.body === "string" ? init.body : undefined;
    sent.push({ url: String(input), method: init?.method ?? "GET", body: text === undefined ? undefined : JSON.parse(text) });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  },
});
const upload = { fileName: "izmisljeni-tlocrt.dwg", contentBase64: "YSxi", previewBase64: "eHl6" };

describe("drawings port", () => {
  it("reads the list of the student's work and the mentor's", async () => {
    const sent: Sent[] = [];
    expect(await drawingsPort(api(200, { drawings: [drawing()] }, sent)).list(ASSIGNMENT)).toEqual({ kind: "ready", drawings: [drawing()] });
    expect(sent[0]?.url).toBe(`http://ductura.test/api/v1/student/assignments/${ASSIGNMENT}/drawings`);
    expect(await mentorPort(api(200, { drawings: [] }, sent)).list(ASSIGNMENT, STUDENT)).toEqual({ kind: "ready", drawings: [] });
    expect(sent[1]?.url).toBe(`http://ductura.test/api/v1/teacher/assignments/${ASSIGNMENT}/students/${STUDENT}/drawings`);
  });
  it("reads the mentor's manifest when it includes version 2 without version 1", async () => {
    const visible = drawing({ versions: [version(2)] });
    const port = mentorPort(api(200, { drawings: [visible] }));

    expect(await port.list(ASSIGNMENT, STUDENT)).toEqual({ kind: "ready", drawings: [visible] });
  });
  it("reads 401, 404 and anything else apart, never as an empty list", async () => {
    expect(await drawingsPort(api(401, { error: "unauthorized" })).list(ASSIGNMENT)).toEqual({ kind: "signedOut" });
    expect(await drawingsPort(api(404, { error: "not_found" })).list(ASSIGNMENT)).toEqual({ kind: "notFound" });
    expect(await drawingsPort(api(503, { error: "unavailable" })).list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
    expect(await drawingsPort(api(200, { items: [] })).list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
    const offline = drawingsPort(createApi({ baseUrl: "http://ductura.test", fetchImpl: async () => { throw new TypeError("offline"); } }));
    expect(await offline.list(ASSIGNMENT)).toEqual({ kind: "unavailable" });
  });
  it("adds a drawing and a version with the bodies of the contract", async () => {
    const sent: Sent[] = [];
    const out = await drawingsPort(api(200, { drawing: drawing(), created: true }, sent)).add(ASSIGNMENT, "Tlocrt prizemlja", null, upload);
    expect(out).toEqual({ kind: "ok", drawing: drawing(), created: true });
    expect(sent[0]).toMatchObject({ method: "POST", url: `http://ductura.test/api/v1/student/assignments/${ASSIGNMENT}/drawings`, body: { title: "Tlocrt prizemlja", summary: null, ...upload } });
    await drawingsPort(api(200, { drawing: drawing(), created: true }, sent)).addVersion(DRAWING, 2, "Dodana kota", upload);
    expect(sent[1]).toMatchObject({ method: "POST", url: `http://ductura.test/api/v1/student/drawings/${DRAWING}/versions`, body: { expectedVersion: 2, summary: "Dodana kota", ...upload } });
  });
  it("names every refusal and rejects an answer off the contract", async () => {
    const reason = async (status: number, error: string) => (await drawingsPort(api(status, { error })).addVersion(DRAWING, 1, "x", upload) as { reason: string }).reason;
    expect(await reason(401, "unauthorized")).toBe("signedOut");
    expect(await reason(404, "not_found")).toBe("notFound");
    expect(await reason(409, "conflict")).toBe("conflict");
    expect(await reason(409, "already_submitted")).toBe("alreadySubmitted");
    expect(await reason(413, "body_too_large")).toBe("tooLarge");
    expect(await reason(422, "invalid_input")).toBe("invalid");
    expect(await reason(403, "cross_site")).toBe("forbidden");
    expect(await reason(503, "unavailable")).toBe("failed");
    expect(await drawingsPort(api(200, { drawing: { nope: 1 }, created: true })).add(ASSIGNMENT, "T", null, upload)).toEqual({ kind: "refused", reason: "failed" });
  });
  it("reads the original and the preview of a version, checked by the browser against the digest", async () => {
    const sent: Sent[] = [];
    const file = await drawingsPort(api(200, { drawingId: DRAWING, version: version(2), contentBase64: "YSxi" }, sent)).file(V2);
    expect(sent[0]?.url).toBe(`http://ductura.test/api/v1/work-drawing-versions/${V2}/file`);
    const saved: { name: string; size: number }[] = [];
    expect(await saveOriginal(file, version(2), (blob, name) => saved.push({ name, size: blob.size }))).toBe("saved");
    expect(saved).toEqual([{ name: "izmisljeni-tlocrt.dwg", size: 3 }]);
    let current = true;
    const pending = saveOriginal(file, version(2), (blob, name) => saved.push({ name, size: blob.size }), () => current);
    current = false;
    expect(await pending).toBe("failed");
    expect(saved).toEqual([{ name: "izmisljeni-tlocrt.dwg", size: 3 }]);
    const tampered = await drawingsPort(api(200, { drawingId: DRAWING, version: version(2), contentBase64: "YSxj" })).file(V2);
    const none: unknown[] = [];
    expect(await saveOriginal(tampered, version(2), () => none.push(1))).toBe("mismatch");
    // The same bytes under another version are not the original that was asked for.
    expect(await saveOriginal(file, version(1), () => none.push(1))).toBe("mismatch");
    expect(none).toEqual([]);
    expect(await saveOriginal({ kind: "unavailable" }, version(2))).toBe("failed");
    expect(await saveOriginal({ kind: "signedOut" }, version(2))).toBe("signedOut");
    const preview = await drawingsPort(api(200, { drawingId: DRAWING, version: version(2), previewBase64: "eHl6" }, sent)).preview(V2);
    expect(sent[1]?.url).toBe(`http://ductura.test/api/v1/work-drawing-versions/${V2}/preview`);
    // A PNG header of 4 by 3: the size is read before anything is decoded.
    const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 4, 0, 0, 0, 3]);
    const sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", png))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const good = { ...version(2), preview: { ...version(2).preview, byteSize: png.length, sha256 } };
    const image = await previewImage({ kind: "ok", version: good, base64: btoa(String.fromCharCode(...png)) }, good);
    expect([image?.type, image?.size]).toEqual(["image/png", png.length]);
    // Bytes that match the digest but are no PNG are not decoded.
    expect(await previewImage(preview, version(2))).toBeNull();
    // The CSP allows no data: address and a browser decodes no SVG or PDF to a bitmap.
    for (const mediaType of ["image/svg+xml", "application/pdf"] as const) {
      const other = { ...good, preview: { ...good.preview, mediaType } };
      expect(await previewImage({ kind: "ok", version: other, base64: btoa(String.fromCharCode(...png)) }, other)).toBeNull();
    }
    const changed = png.slice();
    changed[23] = 4; // still a PNG of the same length, 4 by 4
    expect(await previewImage({ kind: "ok", version: good, base64: btoa(String.fromCharCode(...changed)) }, good)).toBeNull();
    expect(await drawingsPort(api(404, { error: "not_found" })).file(V2)).toEqual({ kind: "notFound" });
  });
});
