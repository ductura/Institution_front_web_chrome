// NTE-KOD-2: the QR code of a freshly issued enrolment code, without React or a network call.
// The code is the one the issuing answer returned (A-8: it is never read back); the QR holds the link
// of the student's enrolment page with `?kod=`, which that page already reads (student/enrol/code.ts).
import { cleanCode, CODE_RAW_MAX, extractEnrolCode } from "../../student/enrol/code";
import { qrPath } from "../../account/qr";

export const ENROL_PATH = "/student/upis-u-kolegij";

/** The longest link the QR holds; the enrolment field takes at most QR_LINK_MAX characters. */
export const LINK_MAX = 512;

/** The link a student's camera opens, or null for an empty or impossible code or an origin that is not http(s). */
export function enrolLink(origin: string, base: string, code: string): string | null {
  const clean = cleanCode(code);
  if (clean === "" || clean.length > CODE_RAW_MAX) return null;
  if (!/^https?:\/\/[^\s/]+$/i.test(origin)) return null;
  const link = `${origin}${base}${ENROL_PATH}?kod=${encodeURIComponent(clean)}`;
  return link.length <= LINK_MAX ? link : null;
}

/** The drawing of the link, or null when there is no link or the encoder refuses it (too long for any version). */
export function enrolQr(link: string | null): { readonly size: number; readonly d: string } | null {
  if (link === null) return null;
  try {
    return qrPath(link);
  } catch {
    return null;
  }
}

/** A scanned link gives back the code it was made from: the round trip the student's field relies on. */
export const codeOfLink = extractEnrolCode;
