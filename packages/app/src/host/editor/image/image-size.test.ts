import { describe, expect, it } from "vitest";

import { MAX_IMAGE_PIXELS, fitsToDraw, headerSize } from "./image-size.ts";

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const png = (width: number, height: number) => Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, ...u32(width), ...u32(height), 8, 6, 0, 0, 0]);
// SOI, an APP0 segment of 16 bytes, then SOF0 (or SOF2) with precision, height and width.
const jpeg = (width: number, height: number, sof = 0xc0) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array<number>(14).fill(0), 0xff, sof, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 0, 0, 0]);

describe("picture size from the header (SIG-EDITOR-WEB)", () => {
  it("reads the width and height of a PNG and of a baseline or progressive JPEG", () => {
    expect(headerSize(png(640, 480))).toEqual({ width: 640, height: 480 });
    expect(headerSize(jpeg(1200, 800))).toEqual({ width: 1200, height: 800 });
    expect(headerSize(jpeg(300, 200, 0xc2))).toEqual({ width: 300, height: 200 });
  });

  it("gives no size for other bytes or a header cut short", () => {
    expect(headerSize(Uint8Array.from([71, 73, 70, 56, 57, 97]))).toBeNull();
    expect(headerSize(png(640, 480).subarray(0, 20))).toBeNull();
    expect(headerSize(jpeg(1200, 800).subarray(0, 24))).toBeNull();
    expect(headerSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 0, 0, 0, 0, 0, 0]))).toBeNull();
  });

  it("refuses a picture over 50 MP or 20 000 px on a side, an empty one and one without a readable header before it is decoded", () => {
    expect(fitsToDraw(png(5000, 10_000))).toBe(true);
    expect(fitsToDraw(png(20_000, 2000))).toBe(true);
    expect(fitsToDraw(png(20_001, 100))).toBe(false);
    expect(fitsToDraw(jpeg(100, 20_001))).toBe(false);
    expect(5000 * 10_001).toBeGreaterThan(MAX_IMAGE_PIXELS);
    expect(fitsToDraw(png(5000, 10_001))).toBe(false);
    expect(fitsToDraw(png(100_000, 100_000))).toBe(false);
    expect(fitsToDraw(jpeg(65_535, 65_535))).toBe(false);
    expect(fitsToDraw(jpeg(0, 10))).toBe(false);
    expect(fitsToDraw(Uint8Array.from([1, 2, 3]))).toBe(false);
  });
});
