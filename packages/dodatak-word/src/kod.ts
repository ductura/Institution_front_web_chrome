// PROC-DODATAK-WORD: the pairing code, checked on the device before anything is sent. The code is what
// student.addin-link.post shows the student (addin-link-v1): 8 characters of the server's alphabet
// (server/contracts/routes/addin-link.ts, PAIRING_CODE_ALPHABET and PAIRING_CODE_LENGTH; the same as the
// LibreOffice extension's kod.py). The server upper-cases it and drops spaces and hyphens; so does the pane,
// so a mistyped code is caught here and never leaves the document.

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 8;
/** Longer input is never a code; it is not even normalised. */
const MAX_INPUT = 64;
const CODE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** The code as the server reads it, or null when it cannot be a valid code. */
export function normaliseCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > MAX_INPUT) return null;
  const code = input.replace(/[\s-]/g, "").toUpperCase();
  return CODE.test(code) ? code : null;
}
