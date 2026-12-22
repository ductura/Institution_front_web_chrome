/**
 * ARH-D1: the administrator's search for a person to appoint.
 *   institution.users-search.get ?name&role&state=active&appointable=true
 *   -> 200 { users[<=100] { personId, name, roles, state, sameName, sameNameAndRoles }, more } | 401 | 403 | 422 | 429 | 503
 * One attempt per call and never a retry; an answer of any other shape is "unavailable".
 *
 * TODO(ugovor): institution.users-search.get is agreed with the server but is not in the contract extract yet, so the
 * caller passes the transport and only the tests do, with invented answers. Once the extract has it, the transport is
 * createApi, `Found` and `FOUND` come from the contract, and PersonPicker with its reading of every page goes.
 */

import { matchesSchema, type Schema } from "@/client/schema-check";
import { RETRY_MAX_MS, retryDelayMs } from "@/client/submission";

import { failed, type FailedKind } from "../reads";
import { normalizeSearch, type UserRole } from "../users/users";

export type FoundPerson = {
  readonly personId: string;
  readonly name: { readonly givenName: string; readonly familyName: string };
  readonly roles: readonly UserRole[];
  readonly state: "active";
  /** Someone else who matches the same search has this name; the other one may be among those not sent. */
  readonly sameName: boolean;
  /** The same, and with exactly these roles too. */
  readonly sameNameAndRoles: boolean;
};
export type Found = { readonly users: readonly FoundPerson[]; readonly more: boolean };

export type SearchQuery = { readonly name: string; readonly role?: "teacher"; readonly state: "active"; readonly appointable: "true" };
export type SearchCall = (id: "institution.users-search.get", query: SearchQuery, signal: AbortSignal) => Promise<
  | { readonly ok: true; readonly status: number; readonly body: unknown }
  | { readonly ok: false; readonly status: number; readonly retryAfter: string | null }
>;
export type SearchRead =
  | { readonly kind: "ok"; readonly value: Found }
  | { readonly kind: FailedKind }
  | { readonly kind: "tooMany"; readonly waitMs: number };

export const NAME_MAX = 100;
const FOUND: Schema = {
  type: "object",
  required: ["users", "more"],
  properties: {
    more: { type: "boolean" },
    users: {
      type: "array",
      maxItems: 100,
      items: {
        type: "object",
        required: ["personId", "name", "roles", "state", "sameName", "sameNameAndRoles"],
        properties: {
          personId: { type: "string", pattern: "^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$" },
          name: {
            type: "object",
            required: ["givenName", "familyName"],
            properties: { givenName: { type: "string" }, familyName: { type: "string" } },
          },
          roles: { type: "array", items: { anyOf: ["admin", "network_engineer", "teacher", "student"].map((role) => ({ const: role })) } },
          state: { const: "active" },
          sameName: { type: "boolean" },
          sameNameAndRoles: { type: "boolean" },
        },
      },
    },
  },
};

/** The name as it is sent, or null while it is too short to be searched: the server asks for two letters. */
export function searchable(text: string): string | null {
  const name = text.replace(/[\p{Cc}\s]+/gu, " ").trim().slice(0, NAME_MAX).trim();
  return [...normalizeSearch(name).replace(/ /g, "")].length < 2 ? null : name;
}

export async function searchPeople(call: SearchCall, name: string, role: "teacher" | null, signal: AbortSignal): Promise<SearchRead> {
  try {
    const result = await call("institution.users-search.get", { name, ...(role === null ? {} : { role }), state: "active", appointable: "true" }, signal);
    if (!result.ok) {
      if (result.status !== 429) return { kind: failed(result.status) };
      return { kind: "tooMany", waitMs: Math.min(retryDelayMs(result.retryAfter, Date.now()), RETRY_MAX_MS) };
    }
    if (result.status !== 200 || !matchesSchema(FOUND, result.body)) return { kind: "unavailable" };
    const value = result.body as Found;
    // "There are more" with nobody sent would leave the screen without a true sentence.
    if (value.more && value.users.length === 0) return { kind: "unavailable" };
    // The same person twice would look like two people of the same name.
    return new Set(value.users.map((user) => user.personId)).size === value.users.length ? { kind: "ok", value } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
