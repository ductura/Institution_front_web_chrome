import { createApi, type ApiOptions, type Input } from "@/client/api";
import { settleWrite } from "../../shared/actions/write-outcome";
import { fromBase64Url, toBase64Url } from "./encode";
import { securityKeyMessages } from "./messages.hr";

/** What the page may say after a ceremony; never a credential, a challenge or a server error text. */
export type CeremonyResult =
  | { kind: "done" }
  | { kind: "unsupported" | "cancelled" | "no-key" | "already" | "signed-out" | "forbidden" | "refused" | "rejected" | "replay" | "unavailable" | "unconfirmed" };

/** The part of the browser's CredentialsContainer the ceremonies use; injected in tests. */
export type Credentials = Pick<CredentialsContainer, "create" | "get">;
type Options = ApiOptions & { credentials?: Credentials };

const RP_NAME = "Ductura";
const NO_QUERY = { params: undefined, query: undefined } as const;

function containerOf(options?: Options): Credentials | null {
  if (options?.credentials !== undefined) return options.credentials;
  return typeof navigator !== "undefined" && navigator.credentials !== undefined ? navigator.credentials : null;
}

type Finish = "auth.webauthn-registration.post" | "auth.webauthn-assertion.post";

/** The finishing request is the write: an answer that proves nothing is "unconfirmed", never "try again". */
async function finish<Id extends Finish>(call: ReturnType<typeof createApi>, id: Id, body: Input<Id>["body"]): Promise<CeremonyResult> {
  const sent = await settleWrite(() => call(id, { ...NO_QUERY, body } as Input<Id>));
  if (sent.kind === "refused") return failure(sent.status, sent.code, "finish");
  return { kind: sent.kind };
}

/**
 * 401 is the only answer that means "not signed in". 403 `forbidden` is the refusal of the account or of its key;
 * any other 403 is the mutation guard (origin), which says nothing about the account.
 */
function failure(status: number, code: string | undefined, step: "challenge" | "finish"): CeremonyResult {
  if (status === 401) return { kind: "signed-out" };
  if (status === 403) return { kind: code === "forbidden" ? "forbidden" : "refused" };
  if (status === 409) return { kind: code === "counter_not_increased" ? "replay" : "already" };
  if (step === "finish" && (status === 400 || status === 422)) return { kind: code === "challenge_invalid" ? "replay" : "rejected" };
  return { kind: "unavailable" };
}
const codeOf = (answer: { code?: string }) => answer.code;

/** F4-PM2-R16: add a key (registration ceremony); the server issues the challenge and checks the answer. */
/** `accountName`: the account's name in the browser's own dialog, in the words of the page. */
export async function registerKey(options?: Options, accountName: string = securityKeyMessages.accountName): Promise<CeremonyResult> {
  const credentials = containerOf(options);
  if (credentials === null) return { kind: "unsupported" };
  try {
    const call = createApi(options);
    const issued = await call("auth.webauthn-challenge.post", { ...NO_QUERY, body: { purpose: "registration" } });
    if (!issued.ok) return failure(issued.status, codeOf(issued), "challenge");
    const challenge = issued.body;
    if (challenge.purpose !== "registration") return { kind: "unavailable" };
    let made: Credential | null;
    try {
      made = await credentials.create({
        publicKey: {
          challenge: fromBase64Url(challenge.challenge),
          rp: { id: challenge.rpId, name: RP_NAME },
          // Shown in the browser's dialog to any account kind: the page's own words, never a role or personal data.
          user: { id: fromBase64Url(challenge.userHandle), name: accountName, displayName: accountName },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }],
          authenticatorSelection: { userVerification: "required" },
          attestation: "none",
          timeout: challenge.timeoutMs,
        },
      });
    } catch {
      return { kind: "cancelled" };
    }
    const pk = made as PublicKeyCredential | null;
    const response = pk?.response as AuthenticatorAttestationResponse | undefined;
    if (pk === null || response === undefined || typeof response.getAuthenticatorData !== "function") return { kind: "unsupported" };
    return await finish(call, "auth.webauthn-registration.post", {
      credentialId: toBase64Url(pk.rawId),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.getAuthenticatorData()),
    });
  } catch {
    return { kind: "unavailable" };
  }
}

/** F4-PM2-R16: confirm the session with a key already added (assertion ceremony). No key on record is its own result. */
export async function confirmWithKey(options?: Options): Promise<CeremonyResult> {
  const credentials = containerOf(options);
  if (credentials === null) return { kind: "unsupported" };
  try {
    const call = createApi(options);
    const issued = await call("auth.webauthn-challenge.post", { ...NO_QUERY, body: { purpose: "assertion" } });
    if (!issued.ok) return failure(issued.status, codeOf(issued), "challenge");
    const challenge = issued.body;
    if (challenge.purpose !== "assertion") return { kind: "unavailable" };
    if (challenge.allowCredentials.length === 0) return { kind: "no-key" };
    let got: Credential | null;
    try {
      got = await credentials.get({
        publicKey: {
          challenge: fromBase64Url(challenge.challenge),
          rpId: challenge.rpId,
          allowCredentials: challenge.allowCredentials.map((id) => ({ type: "public-key" as const, id: fromBase64Url(id) })),
          userVerification: "required",
          timeout: challenge.timeoutMs,
        },
      });
    } catch {
      return { kind: "cancelled" };
    }
    const pk = got as PublicKeyCredential | null;
    const response = pk?.response as AuthenticatorAssertionResponse | undefined;
    if (pk === null || response === undefined || response.signature === undefined) return { kind: "unsupported" };
    return await finish(call, "auth.webauthn-assertion.post", {
      credentialId: toBase64Url(pk.rawId),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
    });
  } catch {
    return { kind: "unavailable" };
  }
}
