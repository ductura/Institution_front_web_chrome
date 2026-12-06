import { createApi } from "@/client/api";
import { type PassingRules, type RulesBody } from "./model";

export type RulesRead =
  | { kind: "ready"; rules: PassingRules | null }
  | { kind: "signedOut" } | { kind: "forbidden" } | { kind: "missing" } | { kind: "unavailable" };
export type RulesSave =
  | { kind: "saved"; rules: PassingRules | null }
  | { kind: "signedOut" | "forbidden" | "missing" | "invalid" | "unconfirmed" };

export async function readCourseRules(courseId: string, transport = createApi()): Promise<RulesRead> {
  const reply = await transport("teacher.course-passing-rules.get", {
    params: { courseId }, query: undefined, body: undefined,
  }).catch(() => null);
  if (reply?.ok) return { kind: "ready", rules: reply.body.passingRules };
  if (reply?.code === "session_expired") return { kind: "signedOut" };
  switch (reply?.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "missing" };
    default: return { kind: "unavailable" };
  }
}

export async function saveCourseRules(courseId: string, body: RulesBody, transport = createApi()): Promise<RulesSave> {
  const reply = await transport("teacher.course-passing-rules.put", { params: { courseId }, query: undefined, body }).catch(() => null);
  if (reply?.ok) return { kind: "saved", rules: reply.body.passingRules };
  if (reply?.code === "session_expired") return { kind: "signedOut" };
  switch (reply?.status) {
    case 401: return { kind: "signedOut" };
    case 403: return { kind: "forbidden" };
    case 404: return { kind: "missing" };
    case 422: return { kind: "invalid" };
    default: return { kind: "unconfirmed" };
  }
}

export const courseRulesPort = { read: readCourseRules, save: saveCourseRules };
export type CourseRulesPort = Pick<typeof courseRulesPort, "read" | "save">;
