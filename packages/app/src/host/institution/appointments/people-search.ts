/**
 * ARH-D1: the administrator's search for a person to appoint.
 *   institution.users-search.get ?name&role&state=active&appointable=true
 *   -> 200 { users[<=100] { personId, name, roles, state, sameName, sameNameAndRoles }, more } | 401 | 403 | 422 | 503
 * One attempt per call and never a retry; an answer of any other shape is "unavailable". A 429 from in front of the
 * server is not in the contract, but it is respected all the same.
 */

import { browserTransport, createApi, type ApiOptions, type ApiResult } from "@/client/api";
import { RETRY_MAX_MS, retryDelayMs } from "@/client/submission";

import { failed, type FailedKind } from "../reads";
import { normalizeSearch } from "../users/users";

/** `sameName`: someone else who matches the same search has this name, sent or not; `sameNameAndRoles`: with exactly these roles too. */
export type Found = Extract<ApiResult<"institution.users-search.get">, { ok: true }>["body"];
export type FoundPerson = Found["users"][number];

export type SearchRead =
  | { readonly kind: "ok"; readonly value: Found }
  | { readonly kind: FailedKind }
  | { readonly kind: "tooMany"; readonly waitMs: number };

export const NAME_MAX = 100;

/** The name as it is sent, or null while it is too short to be searched: the server asks for two letters. */
export function searchable(text: string): string | null {
  const name = text.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, NAME_MAX).trim();
  return [...normalizeSearch(name).replace(/ /g, "")].length < 2 ? null : name;
}

export async function searchPeople(name: string, role: "teacher" | null, signal: AbortSignal, options: ApiOptions = {}): Promise<SearchRead> {
  let retryAfter: string | null = null;
  const fetchImpl: NonNullable<ApiOptions["fetchImpl"]> = async (input, init) => {
    const response = await (options.fetchImpl ?? browserTransport)(input, { ...init, signal });
    retryAfter = response.headers.get("retry-after");
    return response;
  };
  try {
    const result: ApiResult<"institution.users-search.get"> = await createApi({ ...options, fetchImpl })("institution.users-search.get", {
      params: undefined, query: { name, ...(role === null ? {} : { role }), state: "active", appointable: "true" }, body: undefined,
    });
    if (!result.ok) {
      if (result.status !== 429) return { kind: failed(result.status) };
      return { kind: "tooMany", waitMs: Math.min(retryDelayMs(retryAfter, Date.now()), RETRY_MAX_MS) };
    }
    const value = result.body;
    // Only active people were asked for; the contract also knows the other states.
    if (value.users.some((user) => user.state !== "active")) return { kind: "unavailable" };
    // "There are more" with nobody sent would leave the screen without a true sentence.
    if (value.more && value.users.length === 0) return { kind: "unavailable" };
    // The same person twice would look like two people of the same name.
    return new Set(value.users.map((user) => user.personId)).size === value.users.length ? { kind: "ok", value } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
