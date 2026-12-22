/**
 * ARH-C2: "mark reviewed" names the revision the teacher saw, so a revision that arrived meanwhile is not marked
 * with it. The server names this optional body only in the route's description (ARH-C1), because a body schema would
 * be a breaking change there, so a regenerated extract still has none. Remove this file, its entry in
 * AHEAD_OF_PACKAGE and its type in ApiOperations only once the contract itself describes the body. A server
 * without the field does not mark the seen revision, so this ships after that server is delivered.
 */
export const REVIEW_ROUTE = "work.review.post";

export type ReviewedRevisionBody = { readonly reviewedRevision: number };

export const REVIEWED_REVISION_BODY = {
  type: "object",
  additionalProperties: false,
  required: ["reviewedRevision"],
  properties: { reviewedRevision: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER } },
} as const;

/** The extract's routes with the review body added; a body the extract already describes is kept. */
export function withReviewedRevision<Route extends { readonly body?: unknown }>(routes: ReadonlyMap<string, Route>): ReadonlyMap<string, Route> {
  const route = routes.get(REVIEW_ROUTE);
  if (route === undefined || route.body !== undefined) return routes;
  return new Map(routes).set(REVIEW_ROUTE, { ...route, body: REVIEWED_REVISION_BODY });
}
