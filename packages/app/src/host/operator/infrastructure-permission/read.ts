import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const READ = "ops.infrastructure-permissions.get";
const GRANT = "ops.infrastructure-permissions.post";
const REVOKE = "ops.infrastructure-revocations.post";

export type PermissionData = Extract<ApiResult<typeof READ>, { ok: true }>["body"];
export type PermissionGrant = PermissionData["grants"][number];
export type PermissionEvent = PermissionData["events"][number];

/** The page's read: the grants in force and the log, or why there is nothing to show. */
export type PermissionRead = { kind: "ready"; data: PermissionData } | { kind: "forbidden" } | { kind: "unavailable" };
export type PermissionState = PermissionRead | { kind: "loading" };

export type ChangeKind = "grant" | "revoke";
export type RefusedReason = "forbidden" | "notFound" | "notEligible" | "invalid" | "unavailable";
/**
 * A change is shown only once the server confirms it for the account asked about; `changed` false is the server's
 * "already so" (a grant in force, or no grant to revoke). Anything short of a confirmation is "unconfirmed", never done.
 */
export type ChangeAnswer =
  | { kind: "confirmed"; change: ChangeKind; userId: string; changed: boolean }
  | { kind: "refused"; reason: RefusedReason }
  | { kind: "unconfirmed" };

/** Where the page reads and changes the grants; the page takes a source so its states run on invented answers in tests. */
export type PermissionSource = {
  readonly read: () => Promise<PermissionRead>;
  /** Sent only after the confirmation in the dialog, with an id the page has checked. */
  readonly grant: (userId: string) => Promise<ChangeAnswer>;
  readonly revoke: (userId: string) => Promise<ChangeAnswer>;
};

const none = { params: undefined, query: undefined } as const;

/** OPER-INFRA-DODJELA: one read through the shared client. 401/403 is refused (not the operator); anything else short of 200 is unavailable. */
export async function readPermissions(options?: ApiOptions): Promise<PermissionRead> {
  try {
    const result = await createApi(options)(READ, { params: undefined, query: {}, body: undefined });
    if (result.ok) return { kind: "ready", data: result.body };
    return result.status === 401 || result.status === 403 ? { kind: "forbidden" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

type Failure = { status: number; code?: string };

/**
 * The refusals both changes share. 403 `forbidden` is the refusal of the account; any other 403 is the mutation
 * guard (origin) and, like a missing answer, never reads as done. 409 (grant only) is an account that may not hold it.
 */
function refusal(result: Failure): ChangeAnswer {
  if (result.status === 403 && result.code === "forbidden") return { kind: "refused", reason: "forbidden" };
  if (result.status === 404) return { kind: "refused", reason: "notFound" };
  if (result.status === 409) return { kind: "refused", reason: "notEligible" };
  if (result.status === 422) return { kind: "refused", reason: "invalid" };
  if (result.status === 503) return { kind: "refused", reason: "unavailable" };
  return { kind: "unconfirmed" };
}

/** OPER-INFRA-DODJELA: grants "infrastruktura" to the account; confirmed only for the account asked about. */
export async function grantPermission(userId: string, options?: ApiOptions): Promise<ChangeAnswer> {
  try {
    const result = await createApi(options)(GRANT, { ...none, body: { userId } });
    if (result.ok) {
      return result.body.userId === userId ? { kind: "confirmed", change: "grant", userId, changed: result.body.changed } : { kind: "unconfirmed" };
    }
    return refusal(result);
  } catch {
    return { kind: "unconfirmed" };
  }
}

/** OPER-INFRA-DODJELA: revokes the account's grant; confirmed only for the account asked about. */
export async function revokePermission(userId: string, options?: ApiOptions): Promise<ChangeAnswer> {
  try {
    const result = await createApi(options)(REVOKE, { ...none, body: { userId } });
    if (result.ok) {
      return result.body.userId === userId ? { kind: "confirmed", change: "revoke", userId, changed: result.body.changed } : { kind: "unconfirmed" };
    }
    return refusal(result);
  } catch {
    return { kind: "unconfirmed" };
  }
}

export const serverPermissionSource: PermissionSource = {
  read: () => readPermissions(),
  grant: (userId) => grantPermission(userId),
  revoke: (userId) => revokePermission(userId),
};
