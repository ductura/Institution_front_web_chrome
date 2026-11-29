import { expect, it } from "vitest";
import { sha256Hex, uploadImage } from "./attachment";
import { withoutMetadata } from "./strip-metadata";
import { postViaApi } from "@/client/work-attachments";

const seg = (marker: number, payload: number[]) => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 0xff, ...payload];
const ascii = (t: string) => [...t].map((c) => c.charCodeAt(0));
// Invented Exif block: "GPS" text only, no Orientation.
const exif = seg(0xe1, [...ascii("Exif"), 0, 0, ...ascii("MM"), 0, 42, 0, 0, 0, 8, 0, 0, ...ascii("GPS 0.0N 0.0E")]);
const jpeg = (...middle: number[][]) => new Uint8Array([0xff, 0xd8, ...middle.flat(), ...seg(0xdb, [0, 1, 2, 3]), ...seg(0xda, [1, 2]), 0x11, 0x22, 0xff, 0xd9]);
const chunk = (type: string, data: number[]) => [0, 0, 0, data.length, ...ascii(type), ...data, 0, 0, 0, 0];
const png = (...middle: number[][]) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]), ...middle.flat(), ...chunk("IDAT", [1, 2, 3]), ...chunk("IEND", [])]);
const has = (bytes: Uint8Array, text: string) => Buffer.from(bytes).includes(text);

it("JPEG with Exif/GPS and a comment loses both, keeps the rest byte for byte", () => {
  const out = withoutMetadata(jpeg(exif, seg(0xfe, ascii("note"))), "image/jpeg")!;
  expect(out).toEqual(jpeg());
  expect(has(out, "GPS")).toBe(false);
});

it("PNG with tEXt, tIME and eXIf loses them", () => {
  const out = withoutMetadata(png(chunk("tEXt", ascii("Author\0Ana")), chunk("tIME", [7, 234, 11, 29, 1, 2, 3]), chunk("eXIf", [1])), "image/png")!;
  expect(out).toEqual(png());
});

it("broken structure gives undefined", () => {
  expect(withoutMetadata(new Uint8Array([0xff, 0xd8, 1, 2, 3]), "image/jpeg")).toBeUndefined();
});

// A stand-in for the server of #692: strips, then answers with the hash of what it stored.
const serverLike = async (body: { imageBase64: string }, stored: Uint8Array[]) => {
  const sent = Uint8Array.from(atob(body.imageBase64), (c) => c.charCodeAt(0));
  const kept = withoutMetadata(sent, "image/jpeg")!;
  stored.push(kept);
  return { ok: true as const, body: { attachmentId: "33333333-3333-4333-8333-333333333333", mediaType: "image/jpeg", attachmentSha256: await sha256Hex(kept) } };
};

it("a phone photo with Exif uploads without attachment_mismatch and what is sent has no metadata", async () => {
  const stored: Uint8Array[] = [];
  const call = (async (_op: string, req: { body: { imageBase64: string } }) => serverLike(req.body, stored)) as never;
  const file = new Blob([jpeg(exif)], { type: "image/jpeg" });
  const result = await uploadImage(file, postViaApi(call, "assignment"));
  expect(result.ok).toBe(true);
  if (result.ok) expect(result.value.attachmentSha256).toBe(await sha256Hex(jpeg()));
  expect(has(stored[0]!, "GPS")).toBe(false);
});

it("the hash check still bites: a server hash that differs is refused", async () => {
  const call = (async () => ({ ok: true, body: { attachmentId: "33333333-3333-4333-8333-333333333333", mediaType: "image/jpeg", attachmentSha256: "0".repeat(64) } })) as never;
  const result = await uploadImage(new Blob([jpeg(exif)], { type: "image/jpeg" }), postViaApi(call, "a"));
  expect(result).toEqual({ ok: false, reason: "send" });
});
