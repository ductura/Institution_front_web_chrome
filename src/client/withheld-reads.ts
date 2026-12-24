/**
 * The teacher's reads that close while the names of an assignment are withheld (ARH-S8c). The first route then
 * answers 503, also for a list of assignments of which only one withholds them; its second version answers in
 * the same shape, with the hand-in time and the deadline flag null. The first route is still asked first, so
 * every other assignment is read as before.
 */
import type { ApiResult, Input } from "./api";

const SECOND = {
  "teacher.submissions.get": "teacher.submissions-third.get",
  "teacher.submission-detail.get": "teacher.submission-detail-second.get",
  "teacher.assignment-submissions.post": "teacher.assignment-submissions-second.post",
  "teacher.assignment-overview.get": "teacher.assignment-overview-second.get",
  "teacher.assignment-follow-up.get": "teacher.assignment-follow-up-second.get",
} as const;

type First = keyof typeof SECOND;
type Second<Id extends First> = (typeof SECOND)[Id];

/** The transport of a read and of its second version, as createApi gives it. */
export type WithheldCall<Id extends First> = <Route extends Id | Second<Id>>(
  id: Route, input: Input<Route>,
) => Promise<ApiResult<Route>>;

/** The answer, and the route that gave it: only the second one may leave a time out. */
export type WithheldAnswer<Id extends First> = { readonly route: Id | Second<Id>; readonly result: ApiResult<Id> | ApiResult<Second<Id>> };

/** Asks the first route, and the second one only after its 503; any other refusal is the answer. */
export async function askWithheld<Id extends First>(id: Id, input: Input<Id>, call: WithheldCall<Id>): Promise<WithheldAnswer<Id>> {
  const result = await call(id, input);
  if (result.ok || result.status !== 503) return { route: id, result };
  const route: Second<Id> = SECOND[id];
  // Both versions take the same parameters and body.
  return { route, result: await call(route, input as unknown as Input<Second<Id>>) };
}
