// NF-KOL-SILABUS-WEB: the one read of the syllabus (student.course-syllabus.get), only through src/client (the contract of
// NF-KOL-SILABUS-SRV). A failed read is never an empty syllabus; "nothing entered yet" is only an answer with syllabus null.
import { createApi } from "../../../../../../../src/client/api";
import { syllabusFrom, type Syllabus } from "./model";

type Reply = { ok: true; body: unknown } | { ok: false; status: number; code?: string };
/** The one call the port needs; the real client by default, a recorded one in tests. */
export type SyllabusCall = (id: "student.course-syllabus.get", input: { params: { courseId: string }; query: undefined; body: undefined }) => Promise<Reply>;

export type SyllabusRead =
  | { kind: "ready"; syllabus: Syllabus }
  | { kind: "none" }
  | { kind: "signedOut" } | { kind: "forbidden" } | { kind: "missing" } | { kind: "unavailable" };

const real: SyllabusCall = (id, input) => (createApi() as unknown as SyllabusCall)(id, input);
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function readSyllabus(courseId: string, call: SyllabusCall = real): Promise<SyllabusRead> {
  const reply = await call("student.course-syllabus.get", { params: { courseId }, query: undefined, body: undefined }).catch(() => null);
  if (reply?.ok) {
    const body = reply.body as { courseId?: unknown; syllabus?: unknown } | null;
    if (body === null || typeof body !== "object" || typeof body.courseId !== "string") return { kind: "unavailable" };
    // An answer for another course is never shown as this one's.
    if (ID.test(courseId) && body.courseId.toLowerCase() !== courseId.toLowerCase()) return { kind: "unavailable" };
    if (body.syllabus === null) return { kind: "none" };
    const syllabus = syllabusFrom(body.syllabus);
    return syllabus === null ? { kind: "unavailable" } : { kind: "ready", syllabus };
  }
  if (reply === null || reply === undefined || typeof reply !== "object") return { kind: "unavailable" };
  if (reply.code === "session_expired" || reply.status === 401) return { kind: "signedOut" };
  if (reply.status === 403) return { kind: "forbidden" };
  if (reply.status === 404) return { kind: "missing" };
  return { kind: "unavailable" };
}

export const syllabusPort = { read: readSyllabus };
export type SyllabusPort = typeof syllabusPort;
