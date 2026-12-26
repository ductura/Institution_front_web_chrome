import { browserTransport, createApi, type ApiOptions } from "../../client/api";

import { readConfirmationCode, readVerificationFields, type VerificationCode } from "./code";

/**
 * `keyId` is the server's opaque label of the verifying key (SRV-JAVNA-POTVRDA-KLJUC: the first 16 hex digits of
 * the SHA-256 of the public key), never the signer's own key id. The page shows it as the server sends it.
 */
export type VerificationResult =
  | { kind: "matched" | "matchedByCode"; submittedAt: string; signedAt: string; keyId: string }
  | { kind: "notMatched" | "unavailable" | "rateLimited" };

export async function verifyReceipt(
  code: VerificationCode,
  options: Pick<ApiOptions, "baseUrl" | "fetchImpl"> = {},
): Promise<VerificationResult> {
  const pair = readVerificationFields(code);
  const single = code.fingerprint === "" ? readConfirmationCode(code.receiptId) : null;
  if (!pair && !single) return { kind: "unavailable" };
  const transport = options.fetchImpl ?? browserTransport;
  try {
    const api = createApi({
      baseUrl: options.baseUrl,
      fetchImpl: (input, init) => transport(input, { ...init, credentials: "omit", cache: "no-store" }),
    });
    const result = pair ? await api("public.verification.post", {
      params: undefined,
      query: undefined,
      body: { submissionId: pair.receiptId, artifactSha256: pair.fingerprint },
    }) : await api("public.verification-code.post", {
      params: undefined,
      query: undefined,
      body: { code: code.receiptId },
    });
    if (!result.ok) return { kind: result.status === 429 ? "rateLimited" : "unavailable" };
    if (!result.body.match) return { kind: "notMatched" };
    const { submittedAt, signedAt, keyId } = result.body;
    return { kind: pair ? "matched" : "matchedByCode", submittedAt, signedAt, keyId };
  } catch {
    return { kind: "unavailable" };
  }
}
