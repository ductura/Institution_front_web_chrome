/** The first field holds either a confirmation code alone or a submission id paired with a fingerprint. */
export type VerificationCode = { receiptId: string; fingerprint: string };

const receiptIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fingerprintPattern = /^[0-9a-f]{64}$/i;

export function readVerificationFields(input: VerificationCode): VerificationCode | null {
  const receiptId = input.receiptId.trim();
  const fingerprint = input.fingerprint.trim();
  if (!receiptIdPattern.test(receiptId) || !fingerprintPattern.test(fingerprint)) return null;
  return { receiptId: receiptId.toLowerCase(), fingerprint: fingerprint.toLowerCase() };
}

/** ConfirmationCode in the server contract. I, L, O and U are outside its alphabet. */
export function readConfirmationCode(value: string): VerificationCode | null {
  return /^[0-9A-HJKMNP-TV-Z]{4}(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/.test(value)
    ? { receiptId: value, fingerprint: "" } : null;
}

export function parseVerificationCode(value: string): VerificationCode | null {
  const code = value.trim().replace(/^#/, "");
  if (code.length > 160) return null;
  if (code.startsWith("k=")) return readConfirmationCode(code.slice(2));

  // Accept exactly the two literal fields in either order. URLSearchParams alone
  // would also accept empty fields, escapes and a leading question mark.
  if (!/^[ro]=[a-fA-F0-9-]+&[ro]=[a-fA-F0-9-]+$/.test(code)) return null;
  const fields = new URLSearchParams(code);
  const receiptId = fields.get("r");
  const fingerprint = fields.get("o");
  return receiptId && fingerprint ? readVerificationFields({ receiptId, fingerprint }) : null;
}
