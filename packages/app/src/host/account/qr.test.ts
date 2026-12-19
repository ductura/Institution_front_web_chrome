// IDE-2FA-WEB-LOGIKA: the QR code of the enrolment URI.
import { encode } from "uqr";
import { describe, expect, it } from "vitest";

import { isOtpauthUri, qrPath } from "./qr";

const URI = `otpauth://totp/Ductura?secret=${"A".repeat(32)}&issuer=Ductura&algorithm=SHA1&digits=6&period=30`;

describe("qr", () => {
  it("takes only the contract's otpauth URI", () => {
    expect(isOtpauthUri(URI)).toBe(true);
    expect(isOtpauthUri("otpauth://totp/Drugo?secret=A")).toBe(false);
    expect(isOtpauthUri("https://ductura.example.invalid/")).toBe(false);
    expect(isOtpauthUri(`otpauth://totp/Ductura?${"a".repeat(300)}`)).toBe(false);
  });
  it("draws exactly the dark modules of the code, with a quiet zone of four", () => {
    const { size, d } = qrPath(URI);
    const { data } = encode(URI, { ecc: "M", border: 4 });
    expect(size).toBe(data.length);
    // Paint the path back into a grid and compare it with the encoder's matrix.
    const grid = data.map((row) => row.map(() => false));
    for (const [, x, y, w] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      for (let i = 0; i < Number(w); i += 1) grid[Number(y)]![Number(x) + i] = true;
    }
    expect(grid).toEqual(data);
    for (let i = 0; i < 4; i += 1) expect(data[i]!.some(Boolean)).toBe(false);
  });
});
