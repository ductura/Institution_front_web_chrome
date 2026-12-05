import { describe, expect, it } from "vitest";

import { checkLogoFile, LOGO_MAX_BYTES, logoDimensions, sniffLogoType, toBase64 } from "./upload";

const png = (width: number, height: number, extra = 0) => {
  const bytes = new Uint8Array(33 + extra);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
};
const riff = (chunk: string, body: number[]) => {
  const bytes = new Uint8Array(30);
  bytes.set([...("RIFF" + "\0\0\0\0" + "WEBP" + chunk).split("").map((c) => c.charCodeAt(0)), 0, 0, 0, 0, ...body].slice(0, 30));
  return bytes;
};
const file = (bytes: Uint8Array, type: string, size = bytes.length) => ({ size, type, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });

describe("provjera slike znaka prije slanja", () => {
  it("prihvaća PNG i čita mu širinu i visinu iz zaglavlja", async () => {
    const out = await checkLogoFile(file(png(462, 75), "image/png"));
    expect(out).toMatchObject({ ok: true, mediaType: "image/png", width: 462, height: 75 });
  });

  it("prihvaća WebP sve tri vrste i čita mu dimenzije", () => {
    const vp8x = riff("VP8X", []);
    vp8x.set([199, 1, 0, 74, 0, 0], 24);
    expect(logoDimensions(vp8x, "image/webp")).toEqual({ width: 456, height: 75 });
    const vp8l = riff("VP8L", [0x2f]);
    new DataView(vp8l.buffer).setUint32(21, (74 << 14) | 461, true);
    expect(logoDimensions(vp8l, "image/webp")).toEqual({ width: 462, height: 75 });
    const vp8 = riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a]);
    new DataView(vp8.buffer).setUint16(26, 120, true);
    new DataView(vp8.buffer).setUint16(28, 60, true);
    expect(logoDimensions(vp8, "image/webp")).toEqual({ width: 120, height: 60 });
  });

  it("odbija tip: SVG, GIF, prazan tip i datoteku čiji sadržaj nije ono što tvrdi", async () => {
    expect(await checkLogoFile(file(png(10, 10), "image/svg+xml"))).toEqual({ ok: false, problem: "type" });
    expect(await checkLogoFile(file(png(10, 10), "image/gif"))).toEqual({ ok: false, problem: "type" });
    expect(await checkLogoFile(file(png(10, 10), ""))).toEqual({ ok: false, problem: "type" });
    // A PNG signature under a WebP name, and text under a PNG name.
    expect(await checkLogoFile(file(png(10, 10), "image/webp"))).toEqual({ ok: false, problem: "type" });
    expect(await checkLogoFile(file(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"), "image/png"))).toEqual({ ok: false, problem: "type" });
  });

  it("odbija veličinu: točno 256 KB prolazi, bajt više ne, i to bez čitanja datoteke", async () => {
    expect(await checkLogoFile(file(png(10, 10, LOGO_MAX_BYTES - 33), "image/png"))).toMatchObject({ ok: true });
    let read = false;
    const big = { size: LOGO_MAX_BYTES + 1, type: "image/png", arrayBuffer: async () => { read = true; return new ArrayBuffer(0); } };
    expect(await checkLogoFile(big)).toEqual({ ok: false, problem: "size" });
    expect(read).toBe(false);
    expect(await checkLogoFile(file(new Uint8Array(0), "image/png"))).toEqual({ ok: false, problem: "empty" });
  });

  it("odbija sliku izvan 4096 px i zaglavlje koje se ne da pročitati", async () => {
    expect(await checkLogoFile(file(png(4097, 10), "image/png"))).toEqual({ ok: false, problem: "dimensions" });
    expect(await checkLogoFile(file(png(4096, 4096), "image/png"))).toMatchObject({ ok: true });
    expect(await checkLogoFile(file(png(0, 10), "image/png"))).toEqual({ ok: false, problem: "unreadable" });
    const truncated = png(10, 10).slice(0, 12);
    expect(await checkLogoFile(file(truncated, "image/png"))).toEqual({ ok: false, problem: "unreadable" });
  });

  it("prepoznaje tip po potpisu, ne po nazivu", () => {
    expect(sniffLogoType(png(1, 1))).toBe("image/png");
    expect(sniffLogoType(riff("VP8L", []))).toBe("image/webp");
    expect(sniffLogoType(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("kodira Base64 kanonski, i za velike slike", () => {
    expect(toBase64(new Uint8Array([72, 105]))).toBe("SGk=");
    const big = new Uint8Array(200_000).map((_, i) => i % 251);
    expect(Buffer.from(toBase64(big), "base64").equals(Buffer.from(big))).toBe(true);
  });
});
