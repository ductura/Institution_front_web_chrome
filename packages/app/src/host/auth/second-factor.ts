/**
 * IDE-2FA-WEB-LOGIKA: the second factor (TOTP) of the person signed in, over the six routes of the
 * server contract (Institution_server server/contracts/routes/totp.ts, in the WEB extract):
 * auth.second-factor.get, auth.totp-enrolment.post, auth.totp-enrolment-confirm.post,
 * auth.totp-verify.post, auth.totp-recovery.post and auth.totp-recovery-codes.post.
 * Sign-in itself stays AAI@EduHr only (D-09): the second factor confirms a session that sign-in has
 * already opened, it is never a way to sign in. The server keeps the gate (SRV #1727); this module only
 * says what to ask the person and reads the answers. Nothing here keeps a code or a secret.
 */
import { createApi } from "../../../../../src/client/api.ts";

/** The answer of auth.second-factor.get. */
export type SecondFactorState = {
  readonly required: boolean;
  readonly totp: "active" | "pending" | "none";
  readonly webauthn: boolean;
  readonly confirmed: boolean;
  readonly recoveryCodesLeft: number;
  readonly locked: boolean;
};

/** Why a request did not do what it asked; each has its own sentence (messages.hr.ts). */
export type Failure = "refused" | "tooMany" | "invalid" | "signedOut" | "forbidden" | "unavailable";

export type StateRead =
  | { readonly kind: "ready"; readonly state: SecondFactorState }
  /** 404: a server without the routes (an older pin); the server gate is not there either. */
  | { readonly kind: "absent" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type CodeCheck = { readonly kind: "confirmed" } | { readonly kind: "failed"; readonly reason: Failure };
export type EnrolmentStart =
  | { readonly kind: "started"; readonly secret: string; readonly otpauthUri: string }
  | { readonly kind: "failed"; readonly reason: Failure };
export type CodesAnswer = { readonly kind: "codes"; readonly codes: readonly string[] } | { readonly kind: "failed"; readonly reason: Failure };

/** Everything the screens ask of the server; tests hand in a fake. */
export type SecondFactorPort = {
  readonly read: () => Promise<StateRead>;
  readonly enrol: () => Promise<EnrolmentStart>;
  readonly confirmEnrolment: (code: string) => Promise<CodesAnswer>;
  readonly verify: (code: string) => Promise<CodeCheck>;
  readonly recover: (code: string) => Promise<CodeCheck>;
  readonly newRecoveryCodes: () => Promise<CodesAnswer>;
};

/** A six-digit code from the app; spaces typed between the digits are dropped. Null when it is not one. */
export function totpCode(input: string): string | null {
  const code = input.replace(/\s+/g, "");
  return /^[0-9]{6}$/.test(code) ? code : null;
}

/** A recovery code as the server gives it (ABCD-EFGH-IJKL-MNOP); case, spaces and dashes typed do not matter. */
export function recoveryCode(input: string): string | null {
  const plain = input.replace(/[\s-]+/g, "").toUpperCase();
  if (!/^[A-Z2-7]{16}$/.test(plain)) return null;
  return plain.match(/.{4}/g)!.join("-");
}

/** The secret in groups of four, for typing it into the app by hand. */
export function secretGroups(secret: string): string {
  return secret.match(/.{1,4}/g)?.join(" ") ?? "";
}

/** What the shell does before a signed-in page: show it, ask for the code, ask to switch it on, or say it is locked. */
export type Gate = "pass" | "code" | "enrol" | "locked";
/** After a refused request also that the state cannot be read. */
export type DemandedGate = Gate | "unavailable";

/**
 * A confirmed session, or one that needs no second factor and has none, sees its page. A person with an
 * active TOTP is asked for its code also where the server does not require it: they switched it on.
 * A read that failed lets the page through: the server still refuses what needs the factor.
 *
 * `demanded` (ARH-W1): the server has already refused a request of this session for the missing factor. A
 * read that fails then says so instead of showing the page again. A read that answers decides by itself: it
 * comes from the same place as the server's own check and is newer than the refusal.
 */
export function gateOf(read: StateRead): Gate;
export function gateOf(read: StateRead, demanded: boolean): DemandedGate;
export function gateOf(read: StateRead, demanded = false): DemandedGate {
  if (read.kind === "unavailable" && demanded) return "unavailable";
  if (read.kind !== "ready") return "pass";
  const { state } = read;
  if (state.confirmed) return "pass";
  if (state.locked && (state.required || state.totp === "active")) return "locked";
  if (state.totp === "active") return "code";
  return state.required ? "enrol" : "pass";
}

type Call = ReturnType<typeof createApi>;
type Refusal = { readonly status: number; readonly code: string };

/** Reads a refusal of any of the six routes. */
export function failureOf(result: Refusal): Failure {
  // The client gives status 0 both to a request it never sent and to an answer it cannot use: only the first is about the input.
  if (result.status === 0) return result.code === "client_rejected" ? "invalid" : "unavailable";
  if (result.status === 401) return "signedOut";
  if (result.status === 429) return "tooMany";
  if (result.status === 422) return result.code === "code_refused" ? "refused" : "invalid";
  if (result.status === 403 && result.code === "forbidden") return "forbidden";
  return "unavailable";
}

/** A transport that throws (no network) is the same as a server that did not answer. */
async function guarded<T>(run: () => Promise<T>, failed: T): Promise<T> {
  try {
    return await run();
  } catch {
    return failed;
  }
}

const UNAVAILABLE = { kind: "failed", reason: "unavailable" } as const;
/** No path parameters and no query on any of the six routes. */
const NONE = { params: undefined, query: undefined } as const;

/**
 * The port over the shared client (src/client/api.ts); `call` is createApi() of the page by default, made at the
 * first request, so a render on the server (no location) builds the port without touching the client.
 */
export function secondFactorPort(given?: Call): SecondFactorPort {
  let made: Call | undefined = given;
  const call: Call = (id, input) => (made ??= createApi())(id, input);
  const check = async (id: "auth.totp-verify.post" | "auth.totp-recovery.post", code: string): Promise<CodeCheck> =>
    guarded(async () => {
      const result = await call(id, { ...NONE, body: { code } });
      return result.ok ? { kind: "confirmed" } : { kind: "failed", reason: failureOf(result) };
    }, UNAVAILABLE);
  return {
    read: () => guarded<StateRead>(async () => {
      const result = await call("auth.second-factor.get", { ...NONE, body: undefined });
      if (result.ok) return { kind: "ready", state: result.body };
      if (result.status === 404) return { kind: "absent" };
      return result.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    }, { kind: "unavailable" }),
    enrol: () => guarded<EnrolmentStart>(async () => {
      const result = await call("auth.totp-enrolment.post", { ...NONE, body: {} });
      return result.ok ? { kind: "started", ...result.body } : { kind: "failed", reason: failureOf(result) };
    }, UNAVAILABLE),
    confirmEnrolment: (code) => guarded<CodesAnswer>(async () => {
      const result = await call("auth.totp-enrolment-confirm.post", { ...NONE, body: { code } });
      return result.ok ? { kind: "codes", codes: result.body.recoveryCodes } : { kind: "failed", reason: failureOf(result) };
    }, UNAVAILABLE),
    verify: (code) => check("auth.totp-verify.post", code),
    recover: (code) => check("auth.totp-recovery.post", code),
    newRecoveryCodes: () => guarded<CodesAnswer>(async () => {
      const result = await call("auth.totp-recovery-codes.post", { ...NONE, body: {} });
      return result.ok ? { kind: "codes", codes: result.body.recoveryCodes } : { kind: "failed", reason: failureOf(result) };
    }, UNAVAILABLE),
  };
}
