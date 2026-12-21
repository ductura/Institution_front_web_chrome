import { createApi, type ApiOptions } from "@/client/api";

/** The state of the student's calendar link: whether one is valid, and since when. */
export type FeedState =
  | { readonly active: true; readonly createdAt: string }
  | { readonly active: false; readonly createdAt: null };

export type FeedRead =
  | { readonly kind: "ready"; readonly state: FeedState }
  | { readonly kind: "signedOut" | "denied" | "unavailable" };
export type FeedCreate =
  | { readonly kind: "created"; readonly createdAt: string; readonly url: string }
  | { readonly kind: "signedOut" | "failed" };
export type FeedRevoke =
  | { readonly kind: "revoked"; readonly state: FeedState }
  | { readonly kind: "signedOut" | "failed" };

export type CalendarFeedPort = {
  readonly read: () => Promise<FeedRead>;
  readonly create: () => Promise<FeedCreate>;
  readonly revoke: () => Promise<FeedRevoke>;
};

const FEED_PATH = /^\/api\/v1\/public\/calendar\/[A-Za-z0-9_-]{43}$/;
const NO_INPUT = { params: undefined, query: undefined, body: undefined } as const;

/** A state of the declared shape, else undefined: an undeclared body is never shown as "no link". */
export function feedStateOf(body: { active?: unknown; createdAt?: unknown }): FeedState | undefined {
  if (body.active === false && body.createdAt === null) return { active: false, createdAt: null };
  if (body.active === true && typeof body.createdAt === "string" && !Number.isNaN(Date.parse(body.createdAt))) {
    return { active: true, createdAt: body.createdAt };
  }
  return undefined;
}

/** The real port over student.calendar-feed.*. The full address is the API's own origin and the path the server answers. */
export function calendarFeedPort(options?: ApiOptions): CalendarFeedPort {
  return {
    async read() {
      try {
        const answer = await createApi(options)("student.calendar-feed.get", { ...NO_INPUT, query: {} });
        if (answer.ok) {
          const state = feedStateOf(answer.body);
          return state === undefined ? { kind: "unavailable" } : { kind: "ready", state };
        }
        if (answer.status === 401) return { kind: "signedOut" };
        return { kind: answer.status === 403 ? "denied" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async create() {
      try {
        const answer = await createApi(options)("student.calendar-feed.post", NO_INPUT);
        if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "failed" };
        const state = feedStateOf(answer.body);
        const path: unknown = answer.body.path;
        if (!state?.active || typeof path !== "string" || !FEED_PATH.test(path)) return { kind: "failed" };
        return { kind: "created", createdAt: state.createdAt, url: new URL(path, options?.baseUrl ?? globalThis.location.origin).href };
      } catch {
        return { kind: "failed" };
      }
    },
    async revoke() {
      try {
        const answer = await createApi(options)("student.calendar-feed.delete", NO_INPUT);
        if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : "failed" };
        const state = feedStateOf(answer.body);
        return state === undefined || state.active ? { kind: "failed" } : { kind: "revoked", state };
      } catch {
        return { kind: "failed" };
      }
    },
  };
}
