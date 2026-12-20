/**
 * IDE-2FA-WEB-LOGIKA: the QR code of the otpauth URI the server gives at enrolment (auth.totp-enrolment.post),
 * drawn as one SVG path, so no markup is built from text. The encoder is uqr (MIT, no dependencies).
 * The URI is shown only while the enrolment screen is open and is never kept.
 */
import { encode } from "uqr";

/** The URI of the contract: otpauth://totp/Ductura?…, at most 256 characters. */
export function isOtpauthUri(uri: string): boolean {
  return uri.length <= 256 && uri.startsWith("otpauth://totp/Ductura?");
}

/** The quiet zone of ISO/IEC 18004: four modules on each side. */
const QUIET_ZONE = 4;

/**
 * The dark modules as one path in a square of `size` modules (quiet zone included): each row's runs of
 * dark modules become one rectangle. Error correction M, which an authenticator app reads from a screen.
 */
export function qrPath(text: string): { readonly size: number; readonly d: string } {
  const { data, size } = encode(text, { ecc: "M", border: QUIET_ZONE });
  const parts: string[] = [];
  data.forEach((row, y) => {
    let x = 0;
    while (x < size) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      const start = x;
      while (x < size && row[x]) x += 1;
      parts.push(`M${start} ${y}h${x - start}v1h${start - x}z`);
    }
  });
  return { size, d: parts.join("") };
}
