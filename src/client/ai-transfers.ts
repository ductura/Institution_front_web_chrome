/**
 * R-9: when each AI transfer of a work was recorded and which AI level held then: work.ai-transfers.get.
 * `aiLevel` null means the level at that moment is not known. Any failure, an older server without the
 * route included, is `unavailable` and never an empty list.
 */
import { createApi } from "./api";

export type AiTransfer = { transferredAt: string; levelName: string | null };
export type AiTransfersResult =
  | { kind: "ready"; transfers: ReadonlyMap<string, AiTransfer> }
  | { kind: "unavailable" };

export async function readAiTransfers(documentId: string, api = createApi()): Promise<AiTransfersResult> {
  try {
    const result = await api("work.ai-transfers.get", { params: { documentId }, query: undefined, body: undefined });
    if (!result.ok) return { kind: "unavailable" };
    const transfers = new Map<string, AiTransfer>();
    for (const t of result.body.transfers) {
      if (Number.isNaN(Date.parse(t.transferredAt))) return { kind: "unavailable" };
      transfers.set(t.aiTransferId, { transferredAt: t.transferredAt, levelName: t.aiLevel?.nameHr ?? null });
    }
    return { kind: "ready", transfers };
  } catch {
    return { kind: "unavailable" };
  }
}
