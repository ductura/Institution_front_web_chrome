// ED-D-SVRHE (SRV#1317): the teacher's optional reason for each purpose an assignment
// does not allow. The same rule as the server's parsePurposeReasons and
// institution.is_ai_purpose_reasons: keys are purposes the version does not allow,
// each reason 1 to 300 characters, NFC, without control or format characters and
// without edge spaces. The form trims and normalizes, so only length and the
// refused characters can make a reason invalid.
import type { AiPurpose } from "./assignment-create";

export type PurposeReasons = Partial<Record<AiPurpose, string>>;

export const MAX_PURPOSE_REASON = 300;

const REFUSED =
  /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF\uFFF9-\uFFFB]/u;
const LONE_SURROGATE = /[\uD800-\uDFFF]/u;

/** The text as it would be sent: NFC, without leading or trailing spaces. */
export function cleanReason(text: string): string {
  return text.normalize("NFC").trim();
}

/** Whether the cleaned text can be sent; an empty text means no reason and is fine. */
export function isReasonValid(text: string): boolean {
  const clean = cleanReason(text);
  if (clean === "") return true;
  return !LONE_SURROGATE.test(clean) && Array.from(clean).length <= MAX_PURPOSE_REASON && !REFUSED.test(clean);
}

/**
 * The reasons to send for the purposes that are not allowed, cleaned, in the
 * order of `purposes`; a reason of an allowed purpose or an empty one is
 * dropped. Null when one of them cannot pass the server.
 */
export function reasonsBody(
  reasons: PurposeReasons | undefined,
  purposes: readonly AiPurpose[],
  allowed: readonly AiPurpose[],
): PurposeReasons | null {
  const body: PurposeReasons = {};
  for (const purpose of purposes) {
    const text = reasons?.[purpose];
    if (text === undefined || allowed.includes(purpose)) continue;
    if (!isReasonValid(text)) return null;
    const clean = cleanReason(text);
    if (clean !== "") body[purpose] = clean;
  }
  return body;
}

/** The body field: absent when there is no reason, as the server stores {}. */
export function reasonsField(body: PurposeReasons): { aiPurposeReasons?: PurposeReasons } {
  return Object.keys(body).length === 0 ? {} : { aiPurposeReasons: body };
}
