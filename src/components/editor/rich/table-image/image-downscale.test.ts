import { expect, it } from "vitest";

import {
  chooseType, encodeWithin, hasTransparency, looksLikeGraphic, prepareImage, prepareSmaller, scaledSize, JPEG_QUALITIES, MAX_UPLOAD_BYTES,
  type Decoded, type ImageIO, type Rendered, type UploadType,
} from "./image-downscale";

const blob = (size: number, type: string) => new Blob([new Uint8Array(size)], { type });

/** A canvas that answers with the sizes the test names, per type and quality. */
function fakeRendered(sizes: { png?: number; jpeg: Record<number, number> }, hasAlpha = false) {
  const calls: string[] = [];
  const rendered: Rendered = {
    hasAlpha: () => hasAlpha,
    async encode(type: UploadType, quality?: number) {
      calls.push(type === "image/png" ? "png" : `jpeg${quality}`);
      const size = type === "image/png" ? sizes.png : sizes.jpeg[quality ?? 0.92];
      return size === undefined ? null : blob(size, type);
    },
  };
  return { rendered, calls };
}

it("scales the longer edge to 2000 and never upscales", () => {
  expect(scaledSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
  expect(scaledSize(3000, 6000)).toEqual({ width: 1000, height: 2000 });
  expect(scaledSize(2000, 1999)).toEqual({ width: 2000, height: 1999 });
  expect(scaledSize(640, 480)).toEqual({ width: 640, height: 480 });
  expect(scaledSize(10000, 1)).toEqual({ width: 2000, height: 1 });
});

it("chooses png for transparency or a smaller png, otherwise jpeg", () => {
  expect(chooseType({ hasAlpha: true, sourceIsPng: false })).toBe("image/png");
  expect(chooseType({ hasAlpha: false, sourceIsPng: true, pngBytes: 100, jpegBytes: 200 })).toBe("image/png");
  expect(chooseType({ hasAlpha: false, sourceIsPng: true, pngBytes: 300, jpegBytes: 200 })).toBe("image/jpeg");
  expect(chooseType({ hasAlpha: false, sourceIsPng: false, pngBytes: 1, jpegBytes: 200 })).toBe("image/jpeg");
});

it("reads the alpha channel", () => {
  expect(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]))).toBe(false);
  expect(hasTransparency(new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 254]))).toBe(true);
});

it("encodes JPEG at 0.85 first and steps the quality down to 0.75 and 0.65", async () => {
  expect(JPEG_QUALITIES).toEqual([0.85, 0.75, 0.65]);
  const first = fakeRendered({ jpeg: { 0.85: 100 } });
  expect((await encodeWithin(first.rendered, false))?.type).toBe("image/jpeg");
  expect(first.calls).toEqual(["jpeg0.85"]);

  const second = fakeRendered({ jpeg: { 0.85: MAX_UPLOAD_BYTES + 1, 0.75: MAX_UPLOAD_BYTES } });
  expect((await encodeWithin(second.rendered, false))?.size).toBe(MAX_UPLOAD_BYTES);
  expect(second.calls).toEqual(["jpeg0.85", "jpeg0.75"]);

  const third = fakeRendered({ jpeg: { 0.85: MAX_UPLOAD_BYTES + 3, 0.75: MAX_UPLOAD_BYTES + 2, 0.65: 5 } });
  expect((await encodeWithin(third.rendered, false))?.size).toBe(5);
  expect(third.calls).toEqual(["jpeg0.85", "jpeg0.75", "jpeg0.65"]);

  const none = fakeRendered({ jpeg: { 0.85: MAX_UPLOAD_BYTES + 3, 0.75: MAX_UPLOAD_BYTES + 2, 0.65: MAX_UPLOAD_BYTES + 1 } });
  expect(await encodeWithin(none.rendered, false)).toBeNull();
});

it("keeps a png that is smaller as png and uses only png for transparency", async () => {
  const smaller = fakeRendered({ png: 50, jpeg: { 0.85: 100 } });
  expect((await encodeWithin(smaller.rendered, true))?.type).toBe("image/png");
  const larger = fakeRendered({ png: 500, jpeg: { 0.85: 100 } });
  expect((await encodeWithin(larger.rendered, true))?.type).toBe("image/jpeg");
  const alpha = fakeRendered({ png: 70, jpeg: { 0.85: 10 } }, true);
  expect((await encodeWithin(alpha.rendered, true))?.type).toBe("image/png");
  expect(alpha.calls).toEqual(["png"]);
  const alphaBig = fakeRendered({ png: MAX_UPLOAD_BYTES + 1, jpeg: {} }, true);
  expect(await encodeWithin(alphaBig.rendered, true)).toBeNull();
});

function ioOf(width: number, height: number, rendered: Rendered, draws: number[][] = []): ImageIO {
  const decoded: Decoded = { width, height, close() {}, render: (w, h) => { draws.push([w, h]); return rendered; } };
  return { decode: async () => decoded };
}

it("passes a png or jpeg within the limits on unchanged and re-encodes the rest", async () => {
  const draws: number[][] = [];
  const { rendered } = fakeRendered({ jpeg: { 0.85: 40 } });
  // SL-2: a jpeg within the limits goes as it came only when encoding it again saves too little
  const little = fakeRendered({ jpeg: { 0.85: 900 } });
  expect(await prepareImage(blob(1000, "image/jpeg"), ioOf(800, 600, little.rendered))).toEqual({ kind: "original" });
  const much = await prepareImage(blob(1000, "image/jpeg"), ioOf(800, 600, rendered));
  expect(much.kind === "encoded" && much.bytes.length).toBe(40);
  // a webp is always re-encoded, a big one is scaled, a png over 5 MiB is re-encoded even when small in pixels
  const webp = await prepareImage(blob(1000, "image/webp"), ioOf(800, 600, rendered, draws));
  expect(webp.kind === "encoded" && webp.type).toBe("image/jpeg");
  const big = await prepareImage(blob(1000, "image/png"), ioOf(5000, 2500, rendered, draws));
  expect(big.kind).toBe("encoded");
  expect(draws).toEqual([[800, 600], [2000, 1000]]);
  const heavy = await prepareImage(blob(MAX_UPLOAD_BYTES + 1, "image/jpeg"), ioOf(800, 600, rendered, draws));
  expect(heavy.kind).toBe("encoded");
});

it("fails with decode when an unreadable file is not a png or jpeg the server takes, and with size when nothing fits", async () => {
  const none: ImageIO = { decode: async () => null };
  expect(await prepareImage(blob(10, "image/webp"), none)).toEqual({ kind: "failed", reason: "decode" });
  expect(await prepareImage(blob(MAX_UPLOAD_BYTES + 1, "image/png"), none)).toEqual({ kind: "failed", reason: "decode" });
  expect(await prepareImage(blob(10, "image/png"), none)).toEqual({ kind: "original" });
  expect(await prepareImage(blob(10, "image/png"), ioOf(100, 100, fakeRendered({ png: 90, jpeg: { 0.85: 90 } }).rendered))).toEqual({ kind: "original" });
  const { rendered } = fakeRendered({ jpeg: { 0.85: MAX_UPLOAD_BYTES + 1, 0.75: MAX_UPLOAD_BYTES + 1, 0.65: MAX_UPLOAD_BYTES + 1 } });
  expect(await prepareImage(blob(10, "image/webp"), ioOf(100, 100, rendered))).toEqual({ kind: "failed", reason: "size" });
});

it("keeps a screenshot or chart lossless and never sends a heavier file than the picked one", async () => {
  const graphic = fakeRendered({ png: 600, jpeg: { 0.85: 100 } });
  const flat: Rendered = { ...graphic.rendered, isGraphic: () => true };
  const sent = await prepareImage(blob(1000, "image/png"), ioOf(800, 600, flat));
  expect(sent.kind === "encoded" && sent.type).toBe("image/png");
  // the same picture as a heavier png stays as it came, also when it had to be drawn smaller
  const heavier: Rendered = { ...fakeRendered({ png: 2000, jpeg: { 0.85: 100 } }).rendered, isGraphic: () => true };
  expect(await prepareImage(blob(1000, "image/png"), ioOf(800, 600, heavier))).toEqual({ kind: "original" });
  expect(await prepareImage(blob(1000, "image/png"), ioOf(4000, 3000, heavier))).toEqual({ kind: "original" });
});

it("leaves a transparent picture of the same size as it came", async () => {
  const { rendered, calls } = fakeRendered({ png: 10, jpeg: {} }, true);
  expect(await prepareImage(blob(1000, "image/png"), ioOf(800, 600, rendered))).toEqual({ kind: "original" });
  expect(calls).toEqual([]);
});

it("finds the largest smaller version that fits, or none", async () => {
  const draws: number[][] = [];
  const { rendered } = fakeRendered({ jpeg: { 0.85: 500, 0.75: 90, 0.65: 80 } });
  const smaller = await prepareSmaller(blob(1000, "image/jpeg"), 100, ioOf(4000, 3000, rendered, draws));
  expect(smaller).toMatchObject({ type: "image/jpeg", width: 1600 });
  expect(smaller?.bytes.length).toBe(90);
  expect(await prepareSmaller(blob(1000, "image/jpeg"), 10, ioOf(4000, 3000, rendered))).toBeNull();
});

it("tells flat areas from a photograph", () => {
  const flat = new Uint8ClampedArray(4 * 100 * 8).fill(200);
  expect(looksLikeGraphic(flat, 100)).toBe(true);
  const noisy = Uint8ClampedArray.from(flat, (_, i) => (i * 37) % 251);
  expect(looksLikeGraphic(noisy, 100)).toBe(false);
});
