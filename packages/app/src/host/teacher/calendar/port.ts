// The real port of the teacher's calendar: teacher.deadline-calendar.get through createApi (src/client; the
// answer is checked against the contract there). 401 is "signed out"; any other failure or shape is
// "unavailable", never an empty calendar (B-6).
import { createApi } from "../../../../../../src/client/api";
import type { CalendarItem } from "./model";

export type CalendarCall = ReturnType<typeof createApi>;
export type CalendarRead =
  | { readonly kind: "ready"; readonly items: readonly CalendarItem[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notTeacher" }
  | { readonly kind: "unavailable" };

export async function readCalendar(range: { from: string; to: string }, client: () => CalendarCall = () => createApi()): Promise<CalendarRead> {
  const answer = await client()("teacher.deadline-calendar.get", { params: undefined, query: range, body: undefined }).catch(() => null);
  if (answer === null) return { kind: "unavailable" };
  if (!answer.ok) return answer.status === 401 ? { kind: "signedOut" } : answer.status === 403 ? { kind: "notTeacher" } : { kind: "unavailable" };
  return { kind: "ready", items: answer.body.items };
}
