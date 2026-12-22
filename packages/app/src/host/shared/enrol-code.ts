// P-11 (NF-1, E-5b): the one rule for an enrolment code, on the home page's code
// card (R-10), in ?kod and in the E-5 field. It is the rule enroll() applies
// before sending (src/components/student/upis/enroll.ts, normalizeCode): no
// spaces or hyphens, capitals. The field shows the code as it will be sent.

/** The longest code the text "8 do 32 slova i brojke" allows; the fields' maxLength. */
export const CODE_MAX = 32;

/** The longest text the field takes: a pasted link of the QR code is longer than the code. */
export const QR_LINK_MAX = 512;

/** The longest raw value the contract's body takes (student.enrollments.post `code`). */
export const CODE_RAW_MAX = 64;

/** The code without spaces or hyphens, in capitals; empty stays empty. */
export function cleanCode(raw: string): string {
  return raw.replace(/[\s-]/g, "").toUpperCase();
}

/**
 * STE-UPS-1: one field takes the code typed or the content of the QR code (the
 * link ".../student/upis-u-kolegij?kod=..."). A link gives its `kod`; anything
 * else is cleaned by the one rule above. Null for a link without a `kod`.
 */
export function extractEnrolCode(raw: string): string | null {
  const text = raw.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || /^\/[^\s]*\?/.test(text)) {
    try {
      const kod = new URL(text, "https://ductura.invalid").searchParams.get("kod");
      return kod === null || cleanCode(kod) === "" ? null : cleanCode(kod).slice(0, CODE_RAW_MAX);
    } catch {
      return null;
    }
  }
  return cleanCode(text).slice(0, CODE_RAW_MAX);
}
