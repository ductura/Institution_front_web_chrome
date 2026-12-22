import { createApi, type ApiOptions } from "@/client/api";
import { writeOutcome } from "../../shared/actions/write-outcome";

export const PRESENCE_STATUSES = ["online", "busy", "away"] as const;
export type PresenceStatus = (typeof PRESENCE_STATUSES)[number];

/** The state of the person (profile.presence.*): a word of the closed set, or none. */
export type PresenceRead =
  | { readonly kind: "ready"; readonly status: PresenceStatus | null }
  | { readonly kind: "signedOut" | "unavailable" };
export type PresenceSave =
  | { readonly kind: "saved"; readonly status: PresenceStatus | null }
  /** `unconfirmed`: the server gave no usable answer, so the state may have been written. */
  | { readonly kind: "signedOut" | "refused" | "failed" | "unconfirmed" };

/** The two calls of the contract, so the page and the shell can be handed a stand-in in a test. */
export type PresencePort = {
  readonly read: () => Promise<PresenceRead>;
  readonly save: (status: PresenceStatus | null) => Promise<PresenceSave>;
};

/** A word of the closed set, else undefined: a body the contract does not declare is never shown as a state. */
export function presenceOf(value: unknown): PresenceStatus | null | undefined {
  if (value === null) return null;
  return PRESENCE_STATUSES.find((word) => word === value);
}

/** The real port: only through the shared client. A transport failure or an undeclared body is "unavailable"/"unconfirmed", never an empty state. */
export function presencePort(options?: ApiOptions): PresencePort {
  return {
    async read() {
      try {
        const answer = await createApi(options)("profile.presence.get", { params: undefined, query: undefined, body: undefined });
        if (answer.ok) {
          const status = presenceOf(answer.body.status);
          return status === undefined ? { kind: "unavailable" } : { kind: "ready", status };
        }
        return answer.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async save(status) {
      try {
        const answer = await createApi(options)("profile.presence.put", { params: undefined, query: undefined, body: { status } });
        if (answer.ok) {
          const kept = presenceOf(answer.body.status);
          return kept === undefined ? { kind: "unconfirmed" } : { kind: "saved", status: kept };
        }
        if (writeOutcome(answer).kind === "unconfirmed") return { kind: "unconfirmed" };
        if (answer.status === 401) return { kind: "signedOut" };
        return answer.status === 422 ? { kind: "refused" } : { kind: "failed" };
      } catch {
        return { kind: "unconfirmed" };
      }
    },
  };
}
