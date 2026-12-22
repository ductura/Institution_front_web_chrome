// WEB-PRILOG-CRTEZ-VERZIJE: invented drawings for the tests (no real person, work or file).
import type { Drawing, Version } from "./model";

export const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
export const STUDENT = "22222222-2222-4222-8222-222222222222";
export const DRAWING = "33333333-3333-4333-8333-333333333333";
export const V1 = "44444444-4444-4444-8444-444444444441";
export const V2 = "44444444-4444-4444-8444-444444444442";
export const AUTHOR = "55555555-5555-4555-8555-555555555555";

// SHA-256 of the ASCII bytes "a,b" (the original) and "xyz" (the preview image); Base64 "YSxi" and "eHl6".
export const AB_SHA = "1eb7c54d52831bbfe8942af0b1c56b7409523a59ed6ca99c1174fef7eb32c1b5";
export const XYZ_SHA = "3608bca1e44ea6c4d268eb6db02260269892c0b42b86bbf1e77a6fa16c3c9282";

export function version(n: number, over: Partial<Version> = {}): Version {
  return {
    versionId: n === 1 ? V1 : V2, version: n, summary: n === 1 ? null : "Dodana kota 120 mm", authorId: AUTHOR, createdAt: `2026-12-0${n}T10:00:00Z`,
    file: { fileName: "izmisljeni-tlocrt.dwg", mediaType: "image/vnd.dwg", byteSize: 3, sha256: AB_SHA },
    preview: { mediaType: "image/png", byteSize: 3, sha256: XYZ_SHA, sameAsFile: false },
    ...over,
  };
}

export const drawing = (over: Partial<Drawing> = {}): Drawing => ({ drawingId: DRAWING, title: "Tlocrt prizemlja", createdAt: "2026-12-01T10:00:00Z", versions: [version(1), version(2)], ...over });
