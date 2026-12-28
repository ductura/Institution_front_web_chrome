import { createApi } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type WorkRetention = MigrationOperations["work.retention.get"]["success"]["body"]["retention"];

// Only a successful, validated response can say there was no submission or no
// rule. A 404 may also mean the server predates the route.
export async function readWorkRetention(documentId: string, api = createApi()): Promise<WorkRetention | null> {
  try {
    const result = await api("work.retention.get", { params: { documentId }, query: undefined, body: undefined });
    return result.ok ? result.body.retention : null;
  } catch {
    return null;
  }
}
