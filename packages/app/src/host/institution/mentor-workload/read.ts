import { createApi, type ApiOptions } from "@/client/api";

import { parseWorkload, type Workload } from "./model";

const READ = "institution.mentor-workload.get";

export type WorkloadRead = { kind: "ready"; workload: Workload } | { kind: "signedOut" | "denied" | "unavailable" };

export async function readWorkload(options?: ApiOptions): Promise<WorkloadRead> {
  try {
    const answer = await createApi(options)(READ, { params: undefined, query: {}, body: undefined });
    if (answer.ok) {
      const workload = parseWorkload(answer.body);
      return workload === null ? { kind: "unavailable" } : { kind: "ready", workload };
    }
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
