/** ED-POB-34: the sources on the account, read before a source of a Word file is added, so that none already there is written over. */
import type { ApiCall } from "../../shared/api-call.ts";
import type { WordSource } from "./word-citations";

export type SourcesCall = ApiCall<"student.work-source-records.get" | "student.work-source-records.put">;
type Held = Record<string, unknown>;
type Failure = { kind: "signedOut" | "unavailable" };

const failed = (status: number): Failure => ({ kind: status === 401 ? "signedOut" : "unavailable" });

export async function readSources(call: SourcesCall, assignmentId: string): Promise<{ kind: "read"; held: Held[] } | Failure> {
  try {
    const answer = await call("student.work-source-records.get", { params: { assignmentId }, query: undefined, body: undefined });
    return answer.ok ? { kind: "read", held: answer.body.sources.map(({ record }) => record) } : failed(answer.status);
  } catch {
    return { kind: "unavailable" };
  }
}

/** One by one, and stops at the first that is not confirmed: what was written is found by its id at the next try. */
export async function addSources(call: SourcesCall, assignmentId: string, sources: readonly WordSource[], wanted: () => boolean): Promise<{ kind: "added" } | Failure> {
  try {
    for (const record of sources) {
      if (!wanted()) return { kind: "unavailable" };
      const answer = await call("student.work-source-records.put", { params: { assignmentId, sourceId: record.id }, query: undefined, body: { record } });
      if (!answer.ok) return failed(answer.status);
      if (answer.body.id !== record.id) return { kind: "unavailable" };
    }
    return { kind: "added" };
  } catch {
    return { kind: "unavailable" };
  }
}
